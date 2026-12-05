# SlideCraft ChatGPT Plugin — Architecture Spec

## Overview
SlideCraft is a dual-protocol ChatGPT plugin that upgrades AI PowerPoint creation with:
1. **Template Search Engine** (`src/services/templateService.ts`): Rich curated library of 10+ multi-domain PPT design templates (palettes, typography, layout rules, sample slides, SVG thumbnails) + optional live web template search adapter (with safe timeout and graceful fallback).
2. **Slide Visual Studio** (`src/services/visualService.ts`): Generates crisp, theme-aware slide graphics and illustrations (hero backgrounds, bar/line/donut charts, KPI stat boards, process flows, roadmaps, 2x2 matrices, architecture diagrams) as both scalable SVG (for live preview) and 2x PNG via `@resvg/resvg-js` (for crisp PPTX embedding), plus optional OpenAI Image API adapter when `OPENAI_API_KEY` is provided.
3. **PPTX Deck Builder** (`src/services/pptxService.ts`): Compiles structured slide outlines + chosen template + generated visuals into genuine 16:9 `.pptx` files via `pptxgenjs`, persisting artifacts to `data/generated/` with download URLs and slide preview metadata.
4. **ChatGPT Integration Layer**:
   - **ChatGPT Apps SDK / MCP Server** (`src/mcp/server.ts`): Streamable HTTP MCP endpoint (`/mcp`) exposing tools (`search_templates`, `get_template_detail`, `generate_slide_visual`, `create_presentation`, `get_presentation_status`) linked via `_meta["openai/outputTemplate"] = "ui://widget/slide-studio.html"` to an interactive Skybridge HTML widget (`src/widget/slideStudioHtml.ts`, `mimeType: "text/html+skybridge"`).
   - **Custom GPT Actions REST API** (`src/http/app.ts` & `src/http/openapi.ts`): Express REST endpoints (`/api/templates/search`, `/api/templates/:id`, `/api/visuals/generate`, `/api/presentations`, `/api/presentations/:id`, `/downloads/:file`, `/visuals/:file`, `/preview/:id`, `/openapi.json`, `/health`).

## Directory Structure
```
src/
  types/
    ppt.ts                 # Shared Zod schemas & TypeScript interfaces
  data/
    templates.ts           # Curated PPT template catalog (10+ themes, Chinese & English tags)
  services/
    templateService.ts     # Template search (weighted scoring + optional web search adapter)
    visualService.ts       # SVG visual/chart/diagram generator + PNG rasterizer + optional OpenAI image provider
    pptxService.ts         # PptxGenJS deck builder + in-memory/disk store
  widget/
    slideStudioHtml.ts     # Self-contained ChatGPT Apps SDK widget (window.openai bridge + standalone preview)
  mcp/
    server.ts              # MCP server factory + tool/resource registration
  http/
    openapi.ts             # OpenAPI 3.1.0 spec generator for Custom GPT Actions
    app.ts                 # Express app wiring MCP (/mcp), REST (/api/*), downloads, previews
  index.ts                 # Entrypoint reading PORT / PUBLIC_BASE_URL
docs/
  chatgpt-setup.md         # Step-by-step setup guide for ChatGPT Apps (MCP) & Custom GPT Actions
  custom-gpt-instructions.md
tests/
  templateService.test.ts
  visualService.test.ts
  pptxService.test.ts
  httpAndMcp.test.ts
```

## Key Conventions
- ESM TypeScript (`"type": "module"`, NodeNext imports with `.js` extension in TS source).
- Zero-config out of the box: works without external API keys or internet access; optional `OPENAI_API_KEY` and `ENABLE_WEB_TEMPLATE_SEARCH=true` enhance capabilities cleanly.
- All user-controlled text embedded in SVG or HTML must be properly XML/HTML escaped to prevent broken markup or XSS.
- Every generated file path must be sanitized against path traversal.
