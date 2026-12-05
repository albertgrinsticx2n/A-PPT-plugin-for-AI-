# SlideCraft 一键云端部署并永久集成到 ChatGPT

本指南带你把 `slidecraft-chatgpt-plugin` 部署到云端拿到**永久固定 HTTPS 地址**，之后只需在 ChatGPT 中绑定一次，即可随时在手机/网页端 ChatGPT 中直接调用（无需本地电脑开机）。

---

## 第一步：把项目推到你的 GitHub 仓库

在 GitHub 新建一个仓库（例如 `slidecraft-chatgpt-plugin`，公开或私有均可），然后在本地项目目录执行：

```powershell
cd C:\Users\32348\.gemini\antigravity\scratch\slidecraft-chatgpt-plugin
git branch -M main
git remote add origin https://github.com/<你的GitHub用户名>/slidecraft-chatgpt-plugin.git
git push -u origin main
```

---

## 第二步：选择任意一个平台一键部署（推荐 Render，免绑卡免费额度）

### 方案 A（推荐）：Render Blueprint 一键部署
项目根目录已内置 [`render.yaml`](../render.yaml) 和 [`Dockerfile`](../Dockerfile)：

1. 登录 [https://dashboard.render.com](https://dashboard.render.com) → 点击 **New +** → **Blueprint**。
2. 授权并选择你的 `slidecraft-chatgpt-plugin` 仓库 → 点击 **Apply**。
3. 等待约 2 分钟 Docker 构建完成，Render 会自动分配一个永久 HTTPS 域名，例如：
   `https://slidecraft-chatgpt-plugin.onrender.com`
4. 浏览器打开 `https://slidecraft-chatgpt-plugin.onrender.com/health`，看到 `"status":"ok"` 即上线成功。

> 可选：在 Render 控制台 → **Environment** 中按需添加：
> - `SLIDECRAFT_API_KEY`：设一个随机密钥（例如 `sc_live_xxx`），保护 `/mcp` 和 `/api/*` 不被外人调用；
> - `OPENAI_API_KEY`：配置后支持 `preferAiImage: true` 生成 AI 插画；
> - `ENABLE_WEB_TEMPLATE_SEARCH=true`：开启联网检索公开模板仓库。

> 注：本服务已启用 `app.set("trust proxy", 1)`，即使不手动填 `PUBLIC_BASE_URL`，在 Render / Railway / Fly.io 反代后也能自动生成正确的 `https://` 下载与预览链接。

---

### 方案 B：Railway 部署
1. 登录 [https://railway.com](https://railway.com) → **New Project** → **Deploy from GitHub Repo** → 选择本仓库。
2. Railway 会自动识别根目录的 [`Dockerfile`](../Dockerfile) 并构建运行。
3. 在服务 **Settings → Networking** 点击 **Generate Domain** 获取永久 HTTPS 域名（在 Healthcheck Path 填入 `/health`）。

---

### 方案 C：Fly.io 部署
项目根目录已内置 [`fly.toml`](../fly.toml)，安装 `flyctl` 后执行：

```powershell
fly auth login
fly launch --copy-config --no-deploy
fly deploy
```

---

## 第三步：永久绑定到 ChatGPT

拿到云端 HTTPS 域名（下面以 `https://你的域名` 代替）后：

### 方式 1（推荐）：ChatGPT Apps / MCP（支持对话内嵌交互式 Slide Studio）
1. 打开 ChatGPT → **Settings（设置）** → **Apps & Connectors（应用与连接器）** → 打开 **Developer mode**。
2. 点击 **Create**：
   - **Name**：`SlideCraft PPT Studio`
   - **MCP Server URL**：`https://你的域名/mcp`
   - **Authentication**：
     - 未设置 `SLIDECRAFT_API_KEY` → 选 **No authentication**
     - 设置了 `SLIDECRAFT_API_KEY` → 选 **Bearer Token / Custom Header** 填入 `Authorization: Bearer <你的密钥>`
3. 保存后在对话里启用 `SlideCraft PPT Studio`，直接对 ChatGPT 说：
   > “帮我做一套 6 页的 AI 产品发布会 PPT：先用 SlideCraft 搜科技发布会模板，画一张架构图和季度增长柱状图，最后导出 PPTX。”

### 方式 2：Custom GPT Actions（OpenAPI 3.1）
1. 打开 ChatGPT → **Explore GPTs** → **Create** → **Configure**。
2. 把 [`docs/custom-gpt-instructions.md`](./custom-gpt-instructions.md) 粘贴到 **Instructions**。
3. 点击 **Create new action** → **Import from URL** → 输入 `https://你的域名/openapi.json`。
4. 若配置了 `SLIDECRAFT_API_KEY`，在 Authentication 选 **API Key → Bearer** 并填入密钥；未配置则选 **None**。
5. 保存后即可直接在该 Custom GPT 内使用。

---

## 本地用 Docker 验证（可选）

```powershell
docker build -t slidecraft-chatgpt-plugin .
docker run --rm -p 3333:3333 slidecraft-chatgpt-plugin
```
访问 `http://localhost:3333/` 和 `http://localhost:3333/health` 验证容器运行状态。
