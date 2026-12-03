# juju's blog

Built with [Astro](https://astro.build).

## 本地开发

```bash
npm install
npm run dev        # http://localhost:4321
```

## 写文章

在 `src/content/blog/` 下新建 `.mdx` 文件：

```mdx
---
title: "文章标题"
description: "文章简介"
author: "juju"
pubDate: 2026-06-15
---

正文内容...
```

文章由 MDX 编译，支持在 Markdown 中导入并使用组件。`author` 可按文章设置，省略时显示 `juju`。

## 部署

push 到 `main` 分支，GitHub Actions 自动构建并部署到 GitHub Pages（leejuju.me）。
