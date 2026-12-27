import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fetchIssues, parseIssueBody, renderIssue, syncIssues } from './sync-issues.mjs';

const repository = 'leeejuju/blog';
const now = '2026-12-03T02:00:00.000Z';
const body = `### 摘要

Issue 发布测试，支持图片和代码。

### 分类

Framework

### 标签

Agent, LangChain，Agent

### 正文

## 示例

![架构图](https://github.com/user-attachments/assets/example.png)

正文中也可以写 {key} 和 <analysis>。

\`\`\`python
print(f"Configuration key {key}")
\`\`\`

| 功能 | 支持 |
| --- | --- |
| 图片 | 是 |

### 摘要

这个标题属于文章正文，不应截断。
`;

function issue(overrides = {}) {
  return { number: 12, title: '文章标题', user: { login: 'leeejuju' }, labels: [{ name: 'blog' }], state: 'open', body, ...overrides };
}

async function temporaryDirectory(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'blog-issue-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('preserves images, braces, code, tables and repeated headings in the article body', () => {
  const parsed = parseIssueBody(body.replace(/\n/g, '\r\n'));
  assert.equal(parsed.section, 'framework');
  assert.equal(parseIssueBody(body.replace('Framework', 'Agent FS & Sandbox')).section, 'agent-fs-sandbox');
  assert.deepEqual(parsed.categories, ['Agent', 'LangChain']);
  assert.equal(parsed.content, body.split('### 正文\n\n')[1].trim());
  assert.deepEqual(parseIssueBody(body.replace('Agent, LangChain，Agent', '_No response_')).categories, []);
});

test('quotes frontmatter values and never turns an Issue title into a file path', () => {
  const article = renderIssue(issue({ title: '../../escape\nauthor: attacker\n---' }), { repository, now });
  assert.match(article, /^---\ntitle: "\.\.\/\.\.\/escape\\nauthor: attacker\\n---"\n/);
  assert.match(article, /\nauthor: "juju"\n/);
  assert.throws(() => renderIssue(issue({ number: '../escape' }), { repository, now }), /编号无效/);
});

test('publishes, updates in place, preserves the publication date, and ignores metadata-only changes', async t => {
  const outputDir = await temporaryDirectory(t);
  const options = { repository, outputDir, now };
  const first = await syncIssues([issue()], options);
  assert.deepEqual(first.created, ['issue-12.md']);
  const file = path.join(outputDir, 'issue-12.md');
  const initial = await readFile(file, 'utf8');
  assert.match(initial, /pubDate: "2026-12-03T02:00:00.000Z"/);
  assert.doesNotMatch(initial, /updatedDate:/);

  const unchanged = await syncIssues([issue({ state: 'closed', updated_at: '2030-01-01T00:00:00Z' })], { ...options, now: '2026-12-04T02:00:00Z' });
  assert.deepEqual(unchanged.unchanged, ['issue-12.md']);
  assert.equal(await readFile(file, 'utf8'), initial);

  const changed = await syncIssues([issue({ title: '修改后的标题', body: body + '\n新增段落。' })], { ...options, now: '2026-12-04T03:00:00Z' });
  assert.deepEqual(changed.updated, ['issue-12.md']);
  const updated = await readFile(file, 'utf8');
  assert.match(updated, /pubDate: "2026-12-03T02:00:00.000Z"/);
  assert.match(updated, /updatedDate: "2026-12-04T03:00:00.000Z"/);
  assert.match(updated, /新增段落。/);
});

test('only publishes owner-authored Issues with the blog label, excluding pull requests', async t => {
  const outputDir = await temporaryDirectory(t);
  const result = await syncIssues([
    issue(),
    issue({ number: 13, user: { login: 'someone-else' } }),
    issue({ number: 14, labels: [] }),
    issue({ number: 15, pull_request: { url: 'https://github.com/leeejuju/blog/pull/15' } }),
  ], { repository, outputDir, now });
  assert.deepEqual(result.created, ['issue-12.md']);
});

test('unpublishes removed labels or deleted Issues without removing manually written files', async t => {
  const outputDir = await temporaryDirectory(t);
  const options = { repository, outputDir, now };
  await syncIssues([issue(), issue({ number: 13 })], options);
  await writeFile(path.join(outputDir, 'issue-99.md'), '# A hand-written file\n');
  await writeFile(path.join(outputDir, 'notes.mdx'), '# Existing MDX\n');
  const result = await syncIssues([issue({ labels: [] })], options);
  assert.deepEqual(result.removed.sort(), ['issue-12.md', 'issue-13.md']);
  assert.equal(await readFile(path.join(outputDir, 'issue-99.md'), 'utf8'), '# A hand-written file\n');
  assert.equal(await readFile(path.join(outputDir, 'notes.mdx'), 'utf8'), '# Existing MDX\n');
});

test('invalid articles fail before changing or removing any files', async t => {
  const outputDir = await temporaryDirectory(t);
  const options = { repository, outputDir, now };
  await syncIssues([issue()], options);
  const before = await readFile(path.join(outputDir, 'issue-12.md'), 'utf8');
  await assert.rejects(syncIssues([
    issue({ number: 13 }),
    issue({ number: 14, body: body.replace('Framework', 'Unknown Section') }),
  ], options), /Issue #14.*未知分类/);
  assert.equal(await readFile(path.join(outputDir, 'issue-12.md'), 'utf8'), before);
  await assert.rejects(readFile(path.join(outputDir, 'issue-13.md')), { code: 'ENOENT' });
  assert.throws(() => parseIssueBody('hello'), /写博客/);
  assert.throws(() => parseIssueBody(body.replace('Issue 发布测试，支持图片和代码。', '_No response_')), /摘要不能为空/);
  assert.throws(() => parseIssueBody(body.split('### 正文')[0] + '### 正文\n\n_No response_'), /正文不能为空/);
});

test('refuses file collisions and symbolic links', async t => {
  const outputDir = await temporaryDirectory(t);
  const file = path.join(outputDir, 'issue-12.md');
  await writeFile(file, 'hand-written content');
  await assert.rejects(syncIssues([issue()], { repository, outputDir, now }), /不是本流程生成/);
  await rm(file);
  await writeFile(path.join(outputDir, 'original.md'), 'do not overwrite');
  await symlink(path.join(outputDir, 'original.md'), file);
  await assert.rejects(syncIssues([issue()], { repository, outputDir, now }), /特殊文件/);
  assert.equal(await readFile(path.join(outputDir, 'original.md'), 'utf8'), 'do not overwrite');
});

test('reads all pages and stops on API errors instead of treating errors as empty content', async () => {
  const calls = [];
  const fetchImpl = async url => {
    const parsed = new URL(url);
    calls.push(parsed);
    return new Response(JSON.stringify(parsed.searchParams.get('page') === '1'
      ? Array.from({ length: 100 }, (_, index) => issue({ number: index + 1 }))
      : [issue({ number: 101 })]), { status: 200 });
  };
  const issues = await fetchIssues(repository, { fetchImpl });
  assert.equal(issues.length, 101);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].searchParams.get('state'), 'all');
  assert.equal(calls[0].searchParams.get('creator'), 'leeejuju');
  await assert.rejects(fetchIssues(repository, {
    fetchImpl: async () => new Response('rate limited', { status: 403 }),
  }), /GitHub API 请求失败 \(403\)/);
});
