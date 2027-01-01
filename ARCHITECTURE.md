# 主站架构

主站由 Node.js 生成静态 HTML。每篇文章都有可直接访问的地址，浏览器脚本在此基础上增强交互。运行命令和文章字段见 [README](README.md)。

## 构建路径

| 职责 | 入口 | 约定 |
| --- | --- | --- |
| 内容 | [content.mjs](site/content.mjs)、[markdown.mjs](site/markdown.mjs) | 读取 `AI/` 笔记，处理草稿、链接和渲染。已有短地址映射见 `site/slugs.json` |
| 时间 | [dates.mjs](site/dates.mjs) | 根据 Git 历史和文章元数据计算日期。构建环境需要完整历史 |
| 页面 | [templates.mjs](site/templates.mjs) | 生成首页、笔记目录、文章详情和共享导航 |
| 输出 | [build.mjs](site/build.mjs) | 组装页面、分享稿、资源和站点地图。先写入 `.site-build/`，成功后替换 `dist/` |

## 浏览器路径

- `/` 的 [home.js](site/public/home.js) 控制首次开场和个人介绍。`/notes/` 的 [site.js](site/public/site.js) 管理检索、分类、文章加载和历史记录。
- [dock.js](site/public/dock.js) 让首页和笔记 共用导航，预载其他入口，切换面板和样式表。页面可能同时存在于 DOM 中，查询元素时要限定范围。
- `/notes/<slug>/` 可从目录打开，也可独立加载。两条路径共用 [reader.js](site/public/reader.js) 的 `mount`。替换阅读器时调用清理函数，避免重复绑定事件。

## 变更边界

新增入口时同步更新模板、构建入口和导航逻辑，检查独立访问与浏览器历史。主题见 [DESIGN.md](DESIGN.md)。

[静态测试](site/tests/site.test.mjs) 检查构建结果。导航切换、主题、阅读位置等运行时行为需要另行在浏览器验证。
