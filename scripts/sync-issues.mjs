import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, unlink, lstat, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OUTPUT_DIR = 'src/content/blog/issues';
export const PUBLISH_LABEL = 'blog';
export const SECTIONS = {
  Framework: 'framework',
  'Paper & Engineering': 'engineering',
  RAG: 'rag',
  Memory: 'memory',
  'Evaluation & Observability': 'eval',
  Infra: 'infra',
  'Agent Concepts': 'agent-concepts',
  'Agent FS & Sandbox': 'agent-fs-sandbox',
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generatedName = /^issue-([1-9]\d*)\.md$/;

export function parseIssueBody(body) {
  // Metadata has a fixed order. Everything after 正文 belongs to the article,
  // including headings with the same names, images, HTML and fenced source code.
  const match = String(body ?? '').replace(/\r\n/g, '\n').trim().match(
    /^### 摘要\n+([\s\S]*?)\n+### 分类\n+([^\n]+)\n+### 标签\n+([\s\S]*?)\n+### 正文\n+([\s\S]*)$/,
  );
  if (!match) throw new Error('请使用「写博客」模板，并保留 摘要、分类、标签、正文 四个字段及顺序。');
  const [, description, sectionLabel, tags, content] = match;
  const section = SECTIONS[sectionLabel.trim()];
  if (!section) throw new Error(`未知分类：${sectionLabel.trim()}`);
  if (!description.trim() || description.trim() === '_No response_') throw new Error('摘要不能为空。');
  if (!content.trim() || content.trim() === '_No response_') throw new Error('正文不能为空。');
  return {
    description: description.trim().replace(/\s+/g, ' '),
    section,
    categories: tags.trim() === '_No response_' ? [] : [...new Set(tags.split(/[,，]/).map(t => t.trim()).filter(Boolean))],
    content: content.trim(),
  };
}

function sourceUrl(repository, number) {
  return `https://github.com/${repository}/issues/${number}`;
}

function readMetadata(text, key) {
  const frontmatter = text?.match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  const value = frontmatter?.split('\n').find(line => line.startsWith(`${key}: `))?.slice(key.length + 2);
  return value === undefined ? undefined : JSON.parse(value);
}

function isManaged(text, repository, number) {
  try {
    return readMetadata(text, 'issueSource') === sourceUrl(repository, number);
  } catch {
    return false;
  }
}

export function renderIssue(issue, { repository, author = 'juju', previous, now = new Date().toISOString() }) {
  if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Issue 编号无效。');
  const title = String(issue.title ?? '').trim();
  if (!title) throw new Error('文章标题不能为空。');
  if (previous !== undefined && !isManaged(previous, repository, issue.number)) {
    throw new Error('目标文件不是本流程生成的文章，已停止以免覆盖。');
  }
  const { content, ...fields } = parseIssueBody(issue.body);
  const metadata = { title, ...fields, author };
  const hash = createHash('sha256').update(JSON.stringify({ metadata, content })).digest('hex');
  if (previous && readMetadata(previous, 'issueContentHash') === hash) return previous;
  const date = new Date(now);
  if (Number.isNaN(date.getTime())) throw new Error('发布时间无效。');
  const pubDate = previous ? readMetadata(previous, 'pubDate') : date.toISOString();
  const header = {
    ...metadata,
    pubDate,
    ...(previous ? { updatedDate: date.toISOString() } : {}),
    issueSource: sourceUrl(repository, issue.number),
    issueContentHash: hash,
  };
  // JSON values are valid YAML values. Quoting prevents title/summary content
  // from introducing new frontmatter keys. Issue content is Markdown, never MDX.
  return `---\n${Object.entries(header).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n\n${content}\n`;
}

export async function syncIssues(issues, {
  repository,
  outputDir = path.join(root, OUTPUT_DIR),
  author = 'juju',
  now = new Date().toISOString(),
}) {
  const owner = repository?.split('/')[0];
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? '')) throw new Error('需要 owner/repository 格式的仓库名。');
  const dirStat = await lstat(outputDir).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (dirStat && (!dirStat.isDirectory() || dirStat.isSymbolicLink())) throw new Error('文章目录必须是普通目录。');
  const names = dirStat ? await readdir(outputDir) : [];
  const existing = new Map();
  for (const name of names.filter(name => generatedName.test(name))) {
    const file = path.join(outputDir, name);
    if (!(await lstat(file)).isFile()) throw new Error(`拒绝覆盖特殊文件：${name}`);
    existing.set(name, await readFile(file, 'utf8'));
  }

  const wanted = new Map();
  // Validate the complete snapshot before any writes or removals. A failed API
  // request or malformed article must not partially remove published content.
  for (const issue of issues) {
    const labels = (issue.labels ?? []).map(label => typeof label === 'string' ? label : label.name);
    if (issue.pull_request || issue.user?.login?.toLowerCase() !== owner.toLowerCase() || !labels.includes(PUBLISH_LABEL)) continue;
    try {
      const name = `issue-${issue.number}.md`;
      if (wanted.has(name)) throw new Error('重复的 Issue 编号。');
      wanted.set(name, renderIssue(issue, { repository, author, previous: existing.get(name), now }));
    } catch (error) {
      throw new Error(`Issue #${issue.number} 无法发布：${error.message}`);
    }
  }

  const result = { created: [], updated: [], removed: [], unchanged: [] };
  await mkdir(outputDir, { recursive: true });
  for (const [name, content] of wanted) {
    if (existing.get(name) === content) result.unchanged.push(name);
    else {
      await writeFile(path.join(outputDir, name), content);
      result[existing.has(name) ? 'updated' : 'created'].push(name);
    }
  }
  for (const [name, content] of existing) {
    const number = Number(name.match(generatedName)[1]);
    if (!wanted.has(name) && isManaged(content, repository, number)) {
      await unlink(path.join(outputDir, name));
      result.removed.push(name);
    }
  }
  return result;
}

export async function githubRequest(repository, endpoint, { token, method = 'GET', body, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`https://api.github.com/repos/${repository}/${endpoint}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const error = new Error(`GitHub API 请求失败 (${response.status})：${endpoint}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function fetchIssues(repository, options = {}) {
  const all = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ state: 'all', labels: PUBLISH_LABEL, creator: repository.split('/')[0], per_page: '100', page: String(page), sort: 'created', direction: 'asc' });
    const batch = await githubRequest(repository, `issues?${params}`, options);
    if (!Array.isArray(batch)) throw new Error('GitHub API 返回了无效的 Issue 列表。');
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

export async function ensureLabel(repository, options = {}) {
  try {
    await githubRequest(repository, `labels/${PUBLISH_LABEL}`, options);
  } catch (error) {
    if (error.status !== 404) throw error;
    await githubRequest(repository, 'labels', { ...options, method: 'POST', body: {
      name: PUBLISH_LABEL, color: '315bff', description: '发布到博客；移除此标签会下架文章',
    } });
  }
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const options = { token: process.env.GITHUB_TOKEN };
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? '')) throw new Error('请设置 GITHUB_REPOSITORY。');
  if (process.argv.includes('--ensure-label')) {
    await ensureLabel(repository, options);
    console.log('blog 发布标签已就绪。');
    return;
  }
  const issues = await fetchIssues(repository, options);
  const result = await syncIssues(issues, { repository });
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `## Issue 文章同步\n\n新增 ${result.created.length} 篇，更新 ${result.updated.length} 篇，下架 ${result.removed.length} 篇，未变 ${result.unchanged.length} 篇。\n\n构建与部署成功后生效。\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
