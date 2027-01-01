# LiberSum99 个人博客

Markdown 是笔记正文的唯一来源。Node.js 在发布前生成个人首页、Notes 目录、独立文章页、站点地图和本地资源。部署后只需静态托管。

[架构说明](ARCHITECTURE.md) · [设计约定](DESIGN.md) · [Agent 协作](AGENTS.md)

## 本地运行

在仓库根目录使用 Node.js 24 和 npm。请保留完整的 Git 提交记录，构建时会读取文章历史。

```sh
npm ci
npm run dev
```

打开 [本地博客](http://127.0.0.1:8000/)。保存 `AI/`、`site/` 或 `docs/` 中的文件后会重新构建，看到完成提示时刷新浏览器。可通过环境变量 `PORT` 更换端口。

- `npm run build` 生成可独立托管的 `dist/`。本地预览和线上发布都以它为站点根目录。
- `npm test` 重新构建并检查文章清单、日期、排序、目录、站内链接、图片、公式和流程图。
- 推送至 `main` 后，GitHub Actions 在检查通过时把 `dist/` 部署到 GitHub Pages。默认站点地址为 `https://libersum99.cc/`，域名配置在 `site/templates.mjs`。

## 代码检查

使用 `npm run check` 依次执行 ESLint、Prettier 检查、构建和静态测试。现有发布流程仍使用 `npm test`。

- `npm run lint` 分别检查 Node.js 模块与浏览器脚本。
- `npm run format:check` 只检查格式。`npm run format` 写入格式化结果。

格式化范围限于主站 `site/` 和根目录的工具配置，不处理博客文章、独立页面和分享稿。

## 新增一篇笔记

在 `AI/<分类>/` 下增加 Markdown 文件。分类取自第一级子目录，标题优先使用正文的一级标题。可选的 YAML 文件头示例如下。

```md
---
slug: retrieval-notes
tags: [RAG, 检索]
draft: true
---

# 检索笔记

## 问题背景
```

准备好发布时移除 `draft: true`。也可以用 `published: false` 将文章排除在生成结果之外。公开仓库中的源文件仍可在 GitHub 访问。站点只收录 `AI/**/*.md` 和现有 [Slidev 分享稿](maintenance/kv-cache-share.md)，其他学习资料不会被自动收录。

- 文章路径为 `/notes/<slug>/`。建议给新文章指定简短且稳定的 `slug`，缺省时使用文件名生成。现有文章的短地址保存在 `site/slugs.json`，改名时应保留原地址。
- Notes 按首次发布时间从新到旧排列。默认沿 Git 改名记录追溯到首次提交。若草稿提前入库或从别处迁入，发布时可在文件头写 `published: 2026-07-23`（也支持 `date`），或填写带时区的 ISO 时间。
- 更新日期取最近一次正文文件变更和文件头 `updated` 中较晚的时间。单纯移动文件、重新构建、在本地修改已有文章都不会刷新日期。首次提交前的新文章用文件修改时间预览。
- 二级标题生成阅读目录。正文可使用相对 Markdown 链接、`[[文章标题]]`、表格、代码、LaTeX、Mermaid 流程图和提示块。相对路径中的空格写为 `%20`。本地插图放在 `AI/` 内。
- 构建会检查失效引用及路径冲突。已发布的文章不能链接到未发布的草稿。

## 工程结构

- `site/content.mjs` 和 `site/markdown.mjs` 解析内容与引用，在构建时生成 HTML、MathML、SVG 和 WebP。
- `site/dates.mjs` 读取文章历史，按发布时间排序。`site/templates.mjs` 生成个人首页 `/`、笔记目录 `/notes/` 和独立文章。首页与笔记目录共享底部导航。
- `site/public/` 包含样式、图标和浏览器脚本。普通点击按需载入文章页和阅读工具，返回时恢复筛选和浏览位置。禁用 JavaScript 时仍可用原生链接打开全文。
- `docs/` 保留头像源图、分享稿和既有独立页面。`site/build.mjs` 按目录复制静态资源。生成的 `dist/` 不提交到 Git。
