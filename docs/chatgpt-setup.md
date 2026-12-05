# 如何将 SlideCraft 接入 ChatGPT

SlideCraft 同时支持 **新版 ChatGPT Apps / MCP Connector**（推荐，支持对话内嵌交互式 PPT 预览卡片）与 **Custom GPT Actions（OpenAPI 3.1）**。

---

## 第一步：本地启动并暴露 HTTPS 公网地址

ChatGPT 要求插件/MCP 服务端通过 **HTTPS** 访问。开发调试阶段可使用 Cloudflare Tunnel 或 ngrok：

```bash
# 1. 启动 SlideCraft 服务
npm run dev

# 2. 新开终端暴露公网 HTTPS（二选一）
cloudflared tunnel --url http://localhost:3333
# 或
ngrok http 3333
```

拿到公网域名（例如 `https://your-demo.trycloudflare.com`）后，重启服务并设置 `PUBLIC_BASE_URL`，确保返回的 `.pptx` 下载链接和图片链接全部使用公网地址：

```powershell
$env:PUBLIC_BASE_URL="https://your-demo.trycloudflare.com"
npm start
```

---

## 方式 A（推荐）：以 ChatGPT App / MCP 方式接入

1. 打开 ChatGPT → **Settings（设置）** → **Apps & Connectors（应用与连接器）** → 开启 **Developer mode（开发者模式）**。
2. 点击 **Create（新建连接器 / App）**：
   - **Name**：`SlideCraft PPT Studio`
   - **MCP Server URL**：`https://your-demo.trycloudflare.com/mcp`
   - **Authentication**：`No authentication`（本地/测试环境；上线生产建议在网关层加 OAuth/Bearer 校验）
3. 保存后回到聊天界面，启用 `SlideCraft PPT Studio`，直接输入：
   > “帮我找一个适合 AI 科技产品发布会的 PPT 模板，先给我画一张核心架构图和季度增长柱状图，然后生成一套 6 页的 16:9 PPTX。”
4. ChatGPT 会依次调用 `search_templates` → `generate_slide_visual` → `create_presentation`，并在聊天窗口内嵌渲染 **Slide Studio** 交互组件，支持翻页预览和一键下载 `.pptx`。

---

## 方式 B：以 Custom GPT Actions 方式接入

1. 打开 ChatGPT → **Explore GPTs** → **Create** → 切换到 **Configure** 标签页。
2. 将 [custom-gpt-instructions.md](./custom-gpt-instructions.md) 中的内容复制到 **Instructions**。
3. 滚动到底部点击 **Create new action**：
   - 点击 **Import from URL**，填入 `https://your-demo.trycloudflare.com/openapi.json`（或直接打开该 URL 复制 JSON 粘贴到 Schema 框中）。
   - **Authentication** 选择 `None`（测试环境）。
4. 在右侧预览框测试：
   > “帮我做一份 5 页的融资路演 BP，先搜一下融资路演模板，再为市场规模页配一张柱状图，最后导出 PPTX 下载链接。”
