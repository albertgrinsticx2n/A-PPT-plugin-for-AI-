import { createHash, timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import cors from "cors";
import express, { type ErrorRequestHandler, type Request, type Response, type NextFunction } from "express";
import { ZodError } from "zod";
import { createSlideCraftMcpServer, formatPresentationPayload, formatVisualPayload } from "../mcp/server.js";
import { PptxService } from "../services/pptxService.js";
import { type TemplateService, templateService as defaultTemplateService } from "../services/templateService.js";
import { VisualService } from "../services/visualService.js";
import { createPresentationInputSchema, generateVisualInputSchema, templateSearchInputSchema } from "../types/ppt.js";
import { renderSlideStudioHtml } from "../widget/slideStudioHtml.js";
import { buildOpenApiSpec } from "./openapi.js";

export interface CreateAppOptions {
  templateService?: TemplateService;
  visualService?: VisualService;
  pptxService?: PptxService;
  publicBaseUrl?: string;
  apiKey?: string;
}

const pptxContentType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

function sendArtifact(res: Response, next: NextFunction, filePath: string | null) {
  if (!filePath) {
    res.status(400).json({ error: "invalid_filename" });
    return;
  }
  res.sendFile(filePath, err => {
    if (!err) return;
    if (!res.headersSent) {
      res.removeHeader("Content-Type");
      res.removeHeader("Content-Disposition");
      if ("status" in err && err.status === 404) {
        res.status(404).json({ error: "artifact_not_found" });
        return;
      }
    }
    next(err);
  });
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const templateService = options.templateService ?? defaultTemplateService;
  const visualService = options.visualService ?? new VisualService({ templateService });
  const pptxService = options.pptxService ?? new PptxService({ templateService, visualService });
  const app = express();
  app.set("trust proxy", 1);
  app.use(cors());

  const configuredKey = (options.apiKey ?? process.env.SLIDECRAFT_API_KEY ?? "").trim();
  if (configuredKey) {
    const expectedDigest = createHash("sha256").update(configuredKey).digest();
    app.use(["/mcp", "/api"], (req, res, next) => {
      const token = /^Bearer ([^\s]+)$/i.exec(req.get("authorization") ?? "")?.[1];
      if (token && timingSafeEqual(createHash("sha256").update(token).digest(), expectedDigest)) {
        next();
        return;
      }
      res.set("WWW-Authenticate", "Bearer").status(401).json({ error: "unauthorized" });
    });
  }
  app.use(express.json({ limit: "4mb" }));

  function resolveBaseUrl(req: Request) {
    return (options.publicBaseUrl || process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
  }

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "slidecraft-chatgpt-plugin",
      protocols: ["chatgpt-apps-mcp", "custom-gpt-openapi-3.1"],
    });
  });
  app.get("/openapi.json", (req, res) => res.json(buildOpenApiSpec(resolveBaseUrl(req))));
  app.get("/.well-known/ai-plugin.json", (req, res) => {
    const base = resolveBaseUrl(req);
    res.json({
      schema_version: "v1",
      name_for_human: "SlideCraft Slide Studio",
      name_for_model: "slidecraft",
      auth: { type: "none" },
      api: { type: "openapi", url: `${base}/openapi.json` },
      mcp: { url: `${base}/mcp` },
    });
  });
  app.get("/", (_req, res) => {
    res.type("html").send(renderSlideStudioHtml({ mode: "templates", templates: templateService.listTemplates() }));
  });

  const handleMcp = async (req: Request, res: Response) => {
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const mcpServer = createSlideCraftMcpServer({ templateService, visualService, pptxService, publicBaseUrl: resolveBaseUrl(req) });
    res.on("close", () => {
      void transport.close();
      void mcpServer.close();
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  };
  app.route("/mcp").post(handleMcp).get(handleMcp).delete(handleMcp);

  app.post("/api/templates/search", async (req, res) => {
    const input = templateSearchInputSchema.parse(req.body);
    const { query, total, sourcesUsed, webSearchStatus, results } = await templateService.searchTemplates(input);
    const templates = results.map(({ template, score, matchedReasons }) => ({ ...template, score, matchedReasons }));
    res.json({ mode: "templates", query, total, sourcesUsed, webSearchStatus, templates });
  });
  app.get("/api/templates/:templateId", (req, res) => {
    const template = templateService.getTemplateById(req.params.templateId);
    if (!template) return res.status(404).json({ error: "template_not_found" });
    return res.json({ mode: "templates", template });
  });
  app.post("/api/visuals/generate", async (req, res) => {
    const input = generateVisualInputSchema.parse(req.body);
    const visual = await visualService.generateVisual(input);
    const templatePalette = templateService.getTemplateById(visual.templateId)?.palette;
    const palette = templatePalette && { ...templatePalette, ...input.paletteOverride };
    res.status(201).json({
      mode: "visual",
      visual: { ...formatVisualPayload(visual, palette, resolveBaseUrl(req)), svg: visual.svg },
    });
  });
  app.post("/api/presentations", async (req, res) => {
    const input = createPresentationInputSchema.parse(req.body);
    const deck = await pptxService.createPresentation(input);
    res.status(201).json({ mode: "presentation", presentation: formatPresentationPayload(deck, resolveBaseUrl(req)) });
  });
  app.get("/api/presentations/:presentationId", (req, res) => {
    const deck = pptxService.getPresentationById(req.params.presentationId);
    if (!deck) return res.status(404).json({ error: "presentation_not_found" });
    return res.json({ mode: "presentation", presentation: formatPresentationPayload(deck, resolveBaseUrl(req)) });
  });

  app.get("/visuals/:filename", (req, res, next) => {
    const { filename } = req.params;
    const filePath = visualService.getSafeFilePath(filename);
    if (filePath) {
      const isSvg = filename.endsWith(".svg");
      res.set("Content-Type", isSvg ? "image/svg+xml; charset=utf-8" : "image/png");
      res.set("X-Content-Type-Options", "nosniff");
      if (isSvg) res.set("Content-Security-Policy", "sandbox");
    }
    sendArtifact(res, next, filePath);
  });
  app.get("/downloads/:filename", (req, res, next) => {
    const { filename } = req.params;
    const filePath = pptxService.getSafeFilePath(filename);
    if (filePath) {
      res.set("Content-Type", pptxContentType);
      res.set("Content-Disposition", `attachment; filename="${filename}"`);
    }
    sendArtifact(res, next, filePath);
  });
  app.get("/preview/:presentationId", (req, res) => {
    const deck = pptxService.getPresentationById(req.params.presentationId);
    if (!deck) return res.status(404).json({ error: "presentation_not_found" });
    const presentation = formatPresentationPayload(deck, resolveBaseUrl(req));
    return res.type("html").send(renderSlideStudioHtml({ mode: "presentation", presentation }));
  });

  const handleValidationError: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof ZodError) {
      res.status(400).json({ error: "validation_error", details: err.issues });
      return;
    }
    next(err);
  };
  app.use(handleValidationError);
  return app;
}
