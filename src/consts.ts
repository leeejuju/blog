// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

export const SITE_TITLE = "juju's blog";
export const SITE_AUTHOR = 'juju';
export const SITE_EMAIL = 'leejuju4work@gmail.com';
export const SITE_DESCRIPTION = 'Agent 框架、多智能体系统、LLM 工程实践。';

export const SECTIONS = [
  {
    id: 'framework',
    label: 'Framework',
    title: 'Agent Framework',
    href: '/framework/',
    description: SITE_DESCRIPTION,
  },
  {
    id: 'engineering',
    label: 'Paper & Engineering',
    title: 'Paper & Engineering',
    href: '/engineering/',
    description: 'Agent 相关的技术文档，随缘翻译',
  },
  {
    id: 'rag',
    label: 'RAG',
    title: 'RAG',
    href: '/rag/',
    description: 'RAG 检索增强生成：策略对比、工程实践与评测。',
  },
  {
    id: 'memory',
    label: 'Memory',
    title: 'Memory',
    href: '/memory/',
    description: 'Agent 记忆系统：Mem0、Zep、EverMemOS 等方案调研与实践。',
  },
  {
    id: 'eval',
    label: 'Evaluation & Observability',
    title: 'Evaluation & Observability',
    href: '/eval/',
    description: 'Agent 评测基准',
  },
  {
    id: 'infra',
    label: 'Infra',
    title: 'Infra',
    href: '/infra/',
    description:
      '推理基础设施 & Agent 基础架构：模型部署、推理优化、vLLM、GPU 集群、Agent Harness 等。',
  },
  {
    id: 'agent-concepts',
    label: 'Agent Concepts',
    title: 'Agent Concepts',
    href: '/agent-concepts/',
    description:
      'Agent 基础概念与原语：CoT、Function Call、Planning、Tool Use 等。',
  },
  {
    id: 'agent-fs-sandbox',
    label: 'Agent FS & Sandbox',
    title: 'Agent FS & Sandbox',
    href: '/agent-fs-sandbox/',
    description: '跟着一条命令走进 Agent 的工作区，研究文件共享、执行隔离与状态恢复。',
  },
] as const;
