# juju's blog

Built with [Astro](https://astro.build).

## 本地开发

```bash
npm install
npm run dev        # http://localhost:4321
```

## 通过 Issue 写文章

1. 打开 [写博客表单](https://github.com/leeejuju/blog/issues/new?template=blog.yml)，Issue 标题就是文章标题。
2. 填写摘要、分类、可选标签和正文。正文支持 Markdown、代码块、表格，可直接拖入图片或粘贴截图。
3. 提交后添加 `blog` 标签。Actions 会同步文章、检查构建并发布到 [leejuju.me](https://leejuju.me/)。
4. 修改同一条 Issue 的标题或正文即可更新文章。编辑时保留 `### 摘要`、`### 分类`、`### 标签`、`### 正文` 四个字段及其顺序。

只有仓库所有者创建、带有 `blog` 标签的 Issue 会发布。未加标签时不会出现在博客，但公开仓库的 Issue 本身仍然公开。

| 操作 | 结果 |
| --- | --- |
| 添加 `blog` 标签 | 发布文章 |
| 编辑已发布 Issue | 更新原文章，网址和首次发布日期保持固定 |
| 移除 `blog` 标签或删除 Issue | 下次同步时下架对应文章 |
| 关闭 Issue | 仅归档，博客文章继续显示 |
| 重新添加 `blog` 标签 | 重新发布，网址仍由 Issue 编号确定 |

文章会备份为 `src/content/blog/issues/issue-编号.md`，网址为 `/blog/issues/issue-编号/`。作者默认 `juju`，首次同步时记录发布日期；只有文章内容变化才更新修改时间。这个目录由同步脚本维护，请在原 Issue 中修改文章。

图片保留 GitHub 上传后的图片地址，暂不下载到仓库。Issue 文章使用普通 Markdown，正文中的 `{key}` 等内容不会作为 MDX 表达式执行；需要自定义组件时，可以继续直接提交 MDX。

发布状态见仓库 [Actions](https://github.com/leeejuju/blog/actions)。构建失败不会部署，也不会提交失败的同步内容，线上保留上一版。修正 Issue 后保存可重新触发；也可以手动运行 `Deploy to GitHub Pages`，同步全部已发布 Issue。

## 直接提交文章文件

在 `src/content/blog/` 下（`issues/` 目录除外）新建 `.md` 或 `.mdx` 文件：

```mdx
---
title: "文章标题"
description: "文章简介"
author: "juju"
pubDate: 2026-06-15
section: "framework"
---

正文内容...
```

`.md` 使用普通 Markdown；`.mdx` 额外支持导入并使用组件。`author` 可按文章设置，省略时显示 `juju`。`section` 可选 `framework`、`engineering`、`rag`、`memory`、`eval`、`infra`、`agent-concepts`、`agent-fs-sandbox`。

## 部署

push 到 `main` 分支或更新已发布 Issue 后，GitHub Actions 自动构建并部署到 GitHub Pages（leejuju.me）。同步、构建、提交文章备份、部署在同一个工作流完成，无需额外配置个人访问令牌。

本地验证：

```bash
npm run test:issues
npm run build
```

需要手动同步时，在仓库根目录运行 `GITHUB_REPOSITORY=leeejuju/blog npm run sync:issues`。可通过环境变量 `GITHUB_TOKEN` 提供读取权限；脚本不会自行提交本地修改。
