import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { GeneratedPresentation, PptxService } from "../services/pptxService.js";
import type { TemplateService } from "../services/templateService.js";
import type { VisualService } from "../services/visualService.js";
import {
  createPresentationInputSchema, generateVisualInputSchema, templateSearchInputSchema,
  type GeneratedVisual, type TemplatePalette,
} from "../types/ppt.js";
import {
  renderSlideStudioHtml, SLIDE_STUDIO_MIME_TYPE, SLIDE_STUDIO_RESOURCE_URI,
} from "../widget/slideStudioHtml.js";

export interface SlideCraftDependencies {
  templateService: TemplateService;
  visualService: VisualService;
  pptxService: PptxService;
  publicBaseUrl: string;
}

export function formatVisualPayload(visual: GeneratedVisual, palette: TemplatePalette | undefined, publicBaseUrl: string) {
  const base = publicBaseUrl.replace(/\/+$/, "");
  const { id, kind, title, templateId, width, height, provider, svgFilename, pngFilename, createdAt } = visual;
  return {
    id, kind, title, templateId, width, height, provider, svgFilename, pngFilename, palette, createdAt,
    svgUrl: `${base}/visuals/${svgFilename}`,
    pngUrl: `${base}/visuals/${pngFilename}`,
  };
}

export function formatPresentationPayload(deck: GeneratedPresentation, publicBaseUrl: string) {
  const base = publicBaseUrl.replace(/\/+$/, "");
  const { id, title, subtitle, author, templateId, templateName, templateNameZh, palette, slideCount, filename, createdAt } = deck;
  const visuals = new Map(deck.visuals.map(visual => [visual.id, visual]));
  const slides = deck.slides.map(slide => {
    const visual = slide.visualId ? visuals.get(slide.visualId) : undefined;
    const stem = slide.visualFilename?.replace(/\.(png|svg)$/i, "") ?? slide.visualId;
    if (!stem) return slide;
    return {
      ...slide,
      visualPngUrl: `${base}/visuals/${visual?.pngFilename ?? `${stem}.png`}`,
      visualSvgUrl: `${base}/visuals/${visual?.svgFilename ?? `${stem}.svg`}`,
    };
  });
  return {
    id, title, subtitle, author, templateId, templateName, templateNameZh, palette, slideCount, filename, slides, createdAt,
    downloadUrl: `${base}/downloads/${filename}`,
    previewUrl: `${base}/preview/${id}`,
  };
}

const widgetMeta = {
  "openai/outputTemplate": SLIDE_STUDIO_RESOURCE_URI,
  "openai/widgetAccessible": true,
};

const textContent = (text: string) => [{ type: "text" as const, text }];

export function createSlideCraftMcpServer(deps: SlideCraftDependencies): McpServer {
  const { templateService, visualService, pptxService, publicBaseUrl } = deps;
  const server = new McpServer({ name: "slidecraft-chatgpt-plugin", version: "1.0.0" });

  server.registerResource("slide-studio-widget", SLIDE_STUDIO_RESOURCE_URI, {
    title: "SlideCraft Slide Studio",
    description: "Interactive PPT template gallery, visual canvas, and slide deck preview widget for ChatGPT.",
    mimeType: SLIDE_STUDIO_MIME_TYPE,
  }, async () => ({
    contents: [{
      uri: SLIDE_STUDIO_RESOURCE_URI,
      mimeType: SLIDE_STUDIO_MIME_TYPE,
      text: renderSlideStudioHtml(),
    }],
  }));

  server.registerTool("search_templates", {
    description: "Search PowerPoint templates by topic, category, or tone.",
    inputSchema: templateSearchInputSchema.shape, _meta: widgetMeta,
  }, async input => {
    const { query, total, sourcesUsed, webSearchStatus, results } = await templateService.searchTemplates(input);
    const templates = results.map(({ template, score, matchedReasons }) => ({ ...template, score, matchedReasons }));
    return {
      content: textContent(`Found ${total} templates. Showing ${templates.length}.`),
      structuredContent: { mode: "templates", query, total, sourcesUsed, webSearchStatus, templates },
    };
  });

  server.registerTool("get_template_detail", {
    description: "Get a template's palette, typography, and recommended layouts.",
    inputSchema: { templateId: z.string() }, _meta: widgetMeta,
  }, async ({ templateId }) => {
    const template = templateService.getTemplateById(templateId);
    if (!template) return { content: textContent(`Template "${templateId}" was not found.`), isError: true };
    return {
      content: textContent(`${template.name} (${template.nameZh}) — ${template.description}`),
      structuredContent: { mode: "templates", template },
    };
  });

  server.registerTool("generate_slide_visual", {
    description: "Generate a slide visual and return its PNG and SVG links.",
    inputSchema: generateVisualInputSchema.shape, _meta: widgetMeta,
  }, async input => {
    const visual = await visualService.generateVisual(input);
    const templatePalette = templateService.getTemplateById(visual.templateId)?.palette;
    const palette = templatePalette && { ...templatePalette, ...input.paletteOverride };
    return {
      content: textContent(`Generated "${visual.title}" (${visual.kind}).`),
      structuredContent: {
        mode: "visual",
        visual: { ...formatVisualPayload(visual, palette, publicBaseUrl), svg: visual.svg },
      },
    };
  });

  server.registerTool("create_presentation", {
    description: "Create a PowerPoint deck from slide specifications.",
    inputSchema: createPresentationInputSchema.shape, _meta: widgetMeta,
  }, async input => {
    const presentation = formatPresentationPayload(await pptxService.createPresentation(input), publicBaseUrl);
    return {
      content: textContent(`Created "${presentation.title}" with ${presentation.slideCount} slides.\n[Download PPTX](${presentation.downloadUrl}) · [Preview slides](${presentation.previewUrl})`),
      structuredContent: { mode: "presentation", presentation },
    };
  });

  server.registerTool("get_presentation_status", {
    description: "Get metadata and links for a generated PowerPoint deck.",
    inputSchema: { presentationId: z.string() }, _meta: widgetMeta,
  }, async ({ presentationId }) => {
    const deck = pptxService.getPresentationById(presentationId);
    if (!deck) return { content: textContent(`Presentation "${presentationId}" was not found.`), isError: true };
    const presentation = formatPresentationPayload(deck, publicBaseUrl);
    return {
      content: textContent(`"${presentation.title}" is ready with ${presentation.slideCount} slides.`),
      structuredContent: { mode: "presentation", presentation },
    };
  });

  return server;
}
