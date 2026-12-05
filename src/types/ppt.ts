import { z } from "zod";

const color = z.string().regex(/^#(?:[\da-f]{3}|[\da-f]{6})$/i);
export const templatePaletteSchema = z.object({
  primary: color, secondary: color, accent: color, background: color,
  surface: color, text: color, mutedText: color,
});
export const templateTypographySchema = z.object({
  titleFont: z.string(), bodyFont: z.string(), monoFont: z.string(),
});
export const slideLayoutTypeSchema = z.enum([
  "cover", "agenda", "content", "two-column", "big-stat", "visual-showcase",
  "timeline", "comparison", "closing",
]);
export const templateCategorySchema = z.enum([
  "business", "tech", "academic", "data", "creative", "minimal", "product", "editorial",
]);
export const templateToneSchema = z.enum(["formal", "modern", "bold", "warm", "minimal"]);
export const pptTemplateSchema = z.object({
  id: z.string(), name: z.string(), nameZh: z.string(),
  category: templateCategorySchema, tone: templateToneSchema, aspectRatio: z.literal("16:9"),
  description: z.string(), descriptionZh: z.string(), tags: z.array(z.string()),
  palette: templatePaletteSchema, typography: templateTypographySchema,
  recommendedLayouts: z.array(slideLayoutTypeSchema), sampleOutline: z.array(z.string()),
  source: z.enum(["curated", "web"]), sourceUrl: z.string().url().optional(), previewSvg: z.string(),
});
export const templateSearchInputSchema = z.object({
  query: z.string(), category: z.string().optional(), tone: z.string().optional(),
  limit: z.number().int().min(1).max(12).default(6), includeWebSearch: z.boolean().default(false),
});
export const visualKindSchema = z.enum([
  "hero-bg", "bar-chart", "line-chart", "donut-chart", "kpi-cards",
  "process-flow", "timeline", "matrix-2x2", "architecture", "comparison-visual",
]);
export const visualDatumSchema = z.object({
  label: z.string(), value: z.number().finite().optional(), unit: z.string().optional(),
  description: z.string().optional(), group: z.string().optional(),
});
export const generateVisualInputSchema = z.object({
  kind: visualKindSchema, title: z.string(), subtitle: z.string().optional(),
  templateId: z.string().optional(), paletteOverride: templatePaletteSchema.partial().optional(),
  data: z.array(visualDatumSchema).optional(), aspectRatio: z.enum(["16:9", "4:3", "1:1"]).optional(),
  prompt: z.string().optional(), preferAiImage: z.boolean().optional(),
});
export const generatedVisualSchema = z.object({
  id: z.string(), kind: visualKindSchema, title: z.string(), templateId: z.string(),
  width: z.number().int().positive(), height: z.number().int().positive(), svg: z.string(),
  pngFilename: z.string(), svgFilename: z.string(), pngPath: z.string(), svgPath: z.string(),
  provider: z.enum(["procedural-svg", "openai-image"]), createdAt: z.string().datetime(),
});
const columnSchema = z.object({ heading: z.string().optional(), items: z.array(z.string()) });
export const slideSpecSchema = z.object({
  title: z.string(), subtitle: z.string().optional(), layout: slideLayoutTypeSchema,
  bullets: z.array(z.string()).optional(), leftColumn: columnSchema.optional(),
  rightColumn: columnSchema.optional(),
  metrics: z.array(z.object({
    label: z.string(), value: z.string(), delta: z.string().optional(),
  })).optional(),
  visualId: z.string().optional(),
  autoVisual: z.object({
    kind: visualKindSchema, title: z.string().optional(), data: z.array(visualDatumSchema).optional(),
  }).optional(),
  speakerNotes: z.string().optional(),
});
export const createPresentationInputSchema = z.object({
  title: z.string(), subtitle: z.string().optional(), author: z.string().optional(),
  templateId: z.string().default("exec-midnight"), slides: z.array(slideSpecSchema),
});

export type TemplatePalette = z.infer<typeof templatePaletteSchema>;
export type TemplateTypography = z.infer<typeof templateTypographySchema>;
export type SlideLayoutType = z.infer<typeof slideLayoutTypeSchema>;
export type PptTemplate = z.infer<typeof pptTemplateSchema>;
export type TemplateSearchInput = z.input<typeof templateSearchInputSchema>;
export type VisualKind = z.infer<typeof visualKindSchema>;
export type VisualDatum = z.infer<typeof visualDatumSchema>;
export type GenerateVisualInput = z.infer<typeof generateVisualInputSchema>;
export type GeneratedVisual = z.infer<typeof generatedVisualSchema>;
export type SlideSpec = z.infer<typeof slideSpecSchema>;
export type CreatePresentationInput = z.input<typeof createPresentationInputSchema>;
