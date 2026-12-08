# Contributing to SlideCraft

欢迎任何形式的贡献：新增高颜值 PPT 模板、扩展画面图表类型、优化版式算法或适配更多 AI 客户端！

## 本地开发流程

```bash
git clone https://github.com/albertgrinsticx2n/A-PPT-plugin-for-AI-.git
cd A-PPT-plugin-for-AI-
npm install
```

## 常用命令

```bash
npm run build           # TypeScript 类型检查
npm run build:prod      # 编译产出 dist/
npm test                # 运行全部 Vitest 测试（含 stdio MCP / HTTP MCP / PPTX / 视觉引擎）
npm run export:bundle   # 从 src/data/templates.ts 同步生成 chatgpt-local-bundle/templates.json
python -m unittest tests/test_chatgpt_bundle.py
```

## 新增 PPT 模板建议
1. 在 `src/data/templates.ts` 中新增模板定义与专属 SVG 缩略图；
2. 运行 `npm run export:bundle` 同步更新 `chatgpt-local-bundle/templates.json`；
3. 确保 `npm test` 与 `python -m unittest tests/test_chatgpt_bundle.py` 全部通过后提交 PR。
