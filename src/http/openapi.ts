import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import {
  createPresentationInputSchema, generatedVisualSchema, generateVisualInputSchema,
  pptTemplateSchema, slideSpecSchema, templatePaletteSchema, templateSearchInputSchema, visualKindSchema,
} from "../types/ppt.js";

const templateResult = pptTemplateSchema.extend({
  score: z.number(),
  matchedReasons: z.array(z.string()),
});

const visual = generatedVisualSchema.omit({ pngPath: true, svgPath: true }).extend({
  pngUrl: z.string().url(),
  svgUrl: z.string().url(),
  palette: templatePaletteSchema.optional(),
});

const presentation = createPresentationInputSchema.omit({ slides: true }).extend({
  id: z.string(),
  templateId: z.string(),
  templateName: z.string(),
  templateNameZh: z.string(),
  palette: templatePaletteSchema,
  slideCount: z.number().int(),
  filename: z.string(),
  downloadUrl: z.string().url(),
  previewUrl: z.string().url(),
  slides: z.array(slideSpecSchema.omit({ autoVisual: true }).extend({
    slideNumber: z.number().int(),
    visualFilename: z.string().optional(),
    visualKind: visualKindSchema.optional(),
    visualPngUrl: z.string().url().optional(),
    visualSvgUrl: z.string().url().optional(),
  })),
  createdAt: z.string().datetime(),
});

const models = {
  TemplateSearchInput: templateSearchInputSchema,
  GenerateVisualInput: generateVisualInputSchema,
  CreatePresentationInput: createPresentationInputSchema,
  TemplateSearchResult: z.object({
    mode: z.literal("templates"),
    query: z.string(),
    total: z.number().int(),
    sourcesUsed: z.array(pptTemplateSchema.shape.source),
    webSearchStatus: z.string(),
    templates: z.array(templateResult),
  }),
  TemplateDetail: z.object({ mode: z.literal("templates"), template: pptTemplateSchema }),
  VisualResult: z.object({ mode: z.literal("visual"), visual }),
  PresentationResult: z.object({ mode: z.literal("presentation"), presentation }),
};

type ModelName = keyof typeof models;

function jsonContent(name: ModelName) {
  return { "application/json": { schema: { $ref: `#/components/schemas/${name}` } } };
}

function response(description: string, name: ModelName) {
  return { description, content: jsonContent(name) };
}

function requestBody(name: ModelName) {
  return { required: true, content: jsonContent(name) };
}

function pathId(name: string) {
  return [{ name, in: "path", required: true, schema: { type: "string" } }];
}

export function buildOpenApiSpec(publicBaseUrl: string): Record<string, unknown> {
  const schemas = Object.fromEntries(Object.entries(models).map(([name, model]) => {
    const { $schema, ...schema } = zodToJsonSchema(model, {
      $refStrategy: "none",
      applyRegexFlags: true,
    });
    return [name, schema];
  }));

  return {
    openapi: "3.1.0",
    info: { title: "SlideCraft PPT Studio API", version: "1.0.0" },
    servers: [{ url: publicBaseUrl }],
    paths: {
      "/api/templates/search": {
        post: {
          operationId: "searchTemplates",
          summary: "Search PowerPoint templates",
          description: "Find ranked templates by query, with optional category, tone, and web search.",
          requestBody: requestBody("TemplateSearchInput"),
          responses: {
            "200": response("Matching templates and search metadata.", "TemplateSearchResult"),
            "400": { description: "Invalid search input." },
          },
        },
      },
      "/api/templates/{templateId}": {
        get: {
          operationId: "getTemplateDetail",
          summary: "Get template details",
          description: "Retrieve the palette, typography, recommended layouts, and preview for a template.",
          parameters: pathId("templateId"),
          responses: {
            "200": response("Template details.", "TemplateDetail"),
            "404": { description: "Template not found." },
          },
        },
      },
      "/api/visuals/generate": {
        post: {
          operationId: "generateSlideVisual",
          summary: "Generate a slide visual",
          description: "Create a themed chart, diagram, or background and return its PNG and SVG links.",
          requestBody: requestBody("GenerateVisualInput"),
          responses: {
            "201": response("Generated visual and asset links.", "VisualResult"),
            "400": { description: "Invalid visual input." },
          },
        },
      },
      "/api/presentations": {
        post: {
          operationId: "createPresentation",
          summary: "Create a PowerPoint presentation",
          description: "Build a PPTX deck from slide specifications and return download and preview links.",
          requestBody: requestBody("CreatePresentationInput"),
          responses: {
            "201": response("Generated presentation and links.", "PresentationResult"),
            "400": { description: "Invalid presentation input." },
          },
        },
      },
      "/api/presentations/{presentationId}": {
        get: {
          operationId: "getPresentationStatus",
          summary: "Get presentation status",
          description: "Retrieve metadata, slide previews, and download links for a generated deck.",
          parameters: pathId("presentationId"),
          responses: {
            "200": response("Presentation metadata and links.", "PresentationResult"),
            "404": { description: "Presentation not found." },
          },
        },
      },
    },
    components: { schemas },
  };
}
