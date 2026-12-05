# SlideCraft — ChatGPT PPT 插件（模板搜索 + 画面制作 + PPTX 生成）

SlideCraft 是一个专为提升 AI 制作 PPT 能力打造的 **ChatGPT 插件服务端**，同时兼容两种 ChatGPT 接入方式：

1. **ChatGPT Apps SDK（MCP Streamable HTTP + Skybridge 交互式组件）**：在 ChatGPT 对话流中直接渲染可交互的 **Slide Studio**（模板画廊、画面画布、16:9 幻灯片预览、备注抽屉与一键下载 `.pptx`）。
2. **Custom GPT Actions（OpenAPI 3.1.0 REST API）**：一键导入 `/openapi.json` 即可接入经典 Custom GPT。

## 核心能力

- **双语模板搜索引擎（`search_templates` / `get_template_detail`）**
  - 内置 10 套差异化精品双语模板（深蓝商务、科技发布会、极简留白、数据分析、学术答辩、杂志品牌、融资路演 BP、AI 黑客松、新中式水墨、ESG 生态），每套含专属配色板、字体搭配、推荐版式和 SVG 缩略图。
  - 支持中英文混合加权检索，并内置可选联网模板检索适配器（设置 `ENABLE_WEB_TEMPLATE_SEARCH=true` 开启，支持超时自动降级到本地精品库）。
- **AI 幻灯片画面生成器（`generate_slide_visual`）**
  - 支持 10 类专业 PPT 画面生成：`hero-bg`、`bar-chart`、`line-chart`、`donut-chart`、`kpi-cards`、`process-flow`、`timeline`、`matrix-2x2`、`architecture`、`comparison-visual`。
  - 默认零依赖、零 Key 即可运行：生成主题化矢量 SVG 并通过 `@resvg/resvg-js` 实时栅格化为 2x 高清 PNG。
  - 可选配置 `OPENAI_API_KEY`，传入 `preferAiImage: true` 时调用 OpenAI Images API，失败时自动降级到内置高清矢量引擎。
- **真实 `.pptx` 导出与在线预览（`create_presentation` / `get_presentation_status`）**
  - 使用 `pptxgenjs` 生成真正可编辑的 16:9 PowerPoint 文件，自动套用模板配色/字体、9 种页面版式、嵌入生成的高清画面 PNG 与演讲者备注。

## 快速启动

```bash
npm install
npm run dev
```

默认监听 `http://localhost:3333`：
- 浏览器交互式预览：`http://localhost:3333/`
- ChatGPT Apps SDK (MCP)：`http://localhost:3333/mcp`
- Custom GPT OpenAPI Schema：`http://localhost:3333/openapi.json`
- 健康检查：`http://localhost:3333/health`

## 环境变量（均可选）

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3333` | 服务监听端口 |
| `PUBLIC_BASE_URL` | 自动按请求 Host 推导 | 部署或内网穿透（ngrok / Cloudflare Tunnel）后的公网 HTTPS 地址 |
| `OPENAI_API_KEY` | 无 | 可选：配置后支持 `preferAiImage: true` 生成 AI 配图 |
| `ENABLE_WEB_TEMPLATE_SEARCH` | `false` | 可选：设为 `true` 允许联网检索公开模板仓库 |

## 接入 ChatGPT 与一键云端部署

详细图文步骤见：
- [一键云端部署指南（Render / Railway / Fly.io / Docker → 永久绑定 ChatGPT）](docs/cloud-deploy.md)
- [本地调试接入指南（Apps SDK / MCP & Custom GPT Actions）](docs/chatgpt-setup.md)
- [Custom GPT 系统提示词模板](docs/custom-gpt-instructions.md)

## 开发与测试

```bash
npm run build   # TypeScript 严格类型检查
npm test        # 运行全部单元测试与 HTTP/MCP 集成测试
```
