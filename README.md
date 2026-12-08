# SlideCraft — 开源本地 AI PPT 插件（零云端 · 模板搜索 + 画面制作 + PPTX 导出）

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)
[![MCP Local Stdio](https://img.shields.io/badge/MCP-Local%20Stdio%20%26%20HTTP-purple.svg)](src/mcp/stdio.ts)

**SlideCraft** 是一个**本地优先、零云端依赖、开源免费**的 AI PPT 增强插件。让 AI 不再只输出文字大纲，而是真正具备 **搜模板 → 画专属画面/图表 → 导出可编辑 `.pptx` 与离线预览** 的完整能力。

---

## 核心特性

- **100% 本地运行，无需云服务器、无需绑卡**：
  - **模式一：本地 MCP 插件（Stdio）** — 直接安装到 **Claude Desktop、Cursor、Windsurf、Antigravity、Codex CLI** 等支持本地 MCP 的 AI 客户端，生成的 `.pptx` 与离线可交互 HTML 预览直接保存到你电脑的 `~/SlideCraft-Output`。
  - **模式二：ChatGPT 零服务器直传包（`chatgpt-local-bundle/`）** — 无需部署任何云端后端，直接把 2 个文件上传到 **ChatGPT Custom GPT Knowledge**，利用 ChatGPT 自带联网搜索 + 生图 + Code Interpreter 直接在对话内生成并下载 `.pptx`。
  - **模式三：可选本地 HTTP / 自托管服务** — 保留 `/mcp`（ChatGPT Apps SDK Skybridge 组件）与 `/openapi.json`（OpenAPI 3.1），可在 `http://localhost:3333/` 浏览器体验或在自己的 Docker 环境运行。
- **双语模板搜索引擎（10 套精品主题 + 可选联网搜索）**：
  - 内置 10 套差异化主题：深蓝商务汇报、科技产品发布会、极简留白风、数据分析与增长报告、学术答辩与论文报告、杂志叙事与品牌提案、融资路演 BP、AI 前沿与黑客松、新中式水墨国潮、ESG 与可持续发展。
  - 支持中英文混合加权检索与分类/语气过滤；可选开启 `ENABLE_WEB_TEMPLATE_SEARCH=true` 联网检索公开模板仓库，断网自动无缝降级到本地库。
- **10 类专业 PPT 画面生成引擎**：
  - 支持 `hero-bg`、`bar-chart`、`line-chart`、`donut-chart`、`kpi-cards`、`process-flow`、`timeline`、`matrix-2x2`、`architecture`、`comparison-visual`。
  - 零 API Key 即可生成匹配模板配色的矢量 SVG 并通过 `@resvg/resvg-js` 输出 2x 高清 PNG；如配置 `OPENAI_API_KEY` 可按需调用 AI 生图并自动降级兜底。
- **真实可编辑 `.pptx` + 离线 HTML 翻页预览**：
  - 支持 9 种专业版式（`cover`、`agenda`、`content`、`two-column`、`big-stat`、`visual-showcase`、`timeline`、`comparison`、`closing`），自动嵌入高清画面与演讲者备注。

---

## 快速安装

### 方式一：本地 MCP 插件直装（推荐 · 零云端 · 支持 Claude / Cursor / Antigravity / Codex）

1. 克隆并编译项目：
```bash
git clone https://github.com/albertgrinsticx2n/A-PPT-plugin-for-AI-.git
cd A-PPT-plugin-for-AI-
npm install
npm run build:prod
```

2. 将以下配置加入到你的 AI 客户端 MCP 配置文件中（示例见 [`configs/mcp-clients.example.json`](configs/mcp-clients.example.json)）：

```json
{
  "mcpServers": {
    "slidecraft": {
      "command": "node",
      "args": [
        "C:/你的路径/A-PPT-plugin-for-AI-/dist/mcp/stdio.js"
      ],
      "env": {
        "SLIDECRAFT_OUTPUT_DIR": "C:/Users/你的用户名/SlideCraft-Output"
      }
    }
  }
}
```

> 常见客户端配置文件位置：
> - **Claude Desktop (Windows)**：`%APPDATA%\Claude\claude_desktop_config.json`
> - **Cursor**：`~/.cursor/mcp.json`（或项目内 `.cursor/mcp.json`）
> - **Windsurf / Antigravity**：在 MCP Servers 设置中粘贴上述 JSON

3. 重启客户端后，直接对 AI 说：
> “用 SlideCraft 帮我搜一个科技产品发布会模板，画一张架构图和季度增长柱状图，生成一套 6 页的 16:9 PPT。”

AI 会直接把生成的 `.pptx` 与离线可双击预览的 `-preview.html` 保存到你本机的 `SlideCraft-Output/decks/` 目录。

---

### 方式二：ChatGPT 零服务器直传版（无需任何云端/绑卡）

ChatGPT 网页端无法直接启动你电脑上的本地进程，但可以通过内置 **Code Interpreter + Web Search + Image Generation** 实现 **零服务器** 运行：

1. 打开 ChatGPT → **Explore GPTs** → **Create** → 切换到 **Configure**。
2. 复制 [`chatgpt-local-bundle/INSTRUCTIONS.md`](chatgpt-local-bundle/INSTRUCTIONS.md) 的内容粘贴到 **Instructions**。
3. 在 **Knowledge** 上传这两个文件：
   - [`chatgpt-local-bundle/templates.json`](chatgpt-local-bundle/templates.json)
   - [`chatgpt-local-bundle/slidecraft_builder.py`](chatgpt-local-bundle/slidecraft_builder.py)
4. 在 **Capabilities** 勾选：
   - ✅ **Web Search**
   - ✅ **Image Generation**
   - ✅ **Code Interpreter & Data Analysis**
5. 点击保存，即可直接在 ChatGPT 里搜模板、画图并直接下载生成的 `.pptx`！

---

### 方式三：本地 HTTP 交互式预览（可选）

如果你想在浏览器打开 Slide Studio 画廊或通过 HTTP MCP / OpenAPI 调试：

```bash
npm run dev
```
- 浏览器画廊预览：`http://localhost:3333/`
- HTTP MCP 端点：`http://localhost:3333/mcp`
- OpenAPI 3.1：`http://localhost:3333/openapi.json`
- 详细说明见 [`docs/chatgpt-setup.md`](docs/chatgpt-setup.md)。

---

## 项目结构

```text
├── src/
│   ├── types/ppt.ts                 # 共享 Zod Schema 与类型
│   ├── data/templates.ts            # 10 套中英双语精品模板与 SVG 缩略图
│   ├── services/
│   │   ├── templateService.ts       # 双语模板检索引擎 + 可选联网适配
│   │   ├── visualService.ts         # 10 类 SVG/2x PNG 画面生成引擎
│   │   └── pptxService.ts           # PptxGenJS 16:9 PPTX 生成服务
│   ├── widget/slideStudioHtml.ts    # 自包含交互式 Slide Studio（离线/Skybridge 双用）
│   ├── mcp/
│   │   ├── server.ts                # MCP 工具与资源注册（支持 local & http 双模式）
│   │   └── stdio.ts                 # 本地直装 Stdio MCP 入口
│   └── http/                        # 可选 Express HTTP + OpenAPI 3.1 服务
├── chatgpt-local-bundle/            # ChatGPT 零服务器直传包（templates.json + Python 引擎 + 指令）
├── configs/mcp-clients.example.json # 本地 AI 客户端 MCP 配置模板
├── scripts/export-templates.ts      # 同步模板库到 ChatGPT 本地包
└── tests/                           # Vitest + Python unittest 全套测试
```

---

## 开发与测试

```bash
npm run build                                        # TypeScript 严格检查
npm run build:prod                                   # 编译 dist/ 产物
npm test                                             # 运行全部 TypeScript 单元测试与 MCP 集成测试
npm run export:bundle                                # 同步模板库到 chatgpt-local-bundle/templates.json
python -m unittest tests/test_chatgpt_bundle.py      # 运行 ChatGPT 零服务器包测试
```

欢迎提 Issue 和 PR，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。本项目基于 [MIT License](LICENSE) 开源。
