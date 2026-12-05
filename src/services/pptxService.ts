import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import {
  createPresentationInputSchema, type CreatePresentationInput, type GeneratedVisual,
  type PptTemplate, type SlideSpec, type TemplatePalette,
} from "../types/ppt.js";
import templateService, { type TemplateService } from "./templateService.js";
import visualService, { type VisualService } from "./visualService.js";

// The package's require entry exports the constructor directly.
const PptxGenJS = createRequire(import.meta.url)("pptxgenjs") as typeof import("pptxgenjs")["default"];
type Pptx = InstanceType<typeof PptxGenJS>;
type TextOptions = NonNullable<Parameters<ReturnType<Pptx["addSlide"]>["addText"]>[1]>;

export interface PresentationSlidePreview extends Omit<SlideSpec, "autoVisual"> {
  slideNumber: number;
  visualFilename?: string;
  visualKind?: GeneratedVisual["kind"];
}

export interface GeneratedPresentation {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  templateId: string;
  templateName: string;
  templateNameZh: string;
  palette: TemplatePalette;
  slideCount: number;
  filename: string;
  filePath: string;
  slides: PresentationSlidePreview[];
  visuals: GeneratedVisual[];
  createdAt: string;
}

type PptxServiceOptions = {
  outputDir?: string;
  templateService?: TemplateService;
  visualService?: VisualService;
};

function hex(color: string): string {
  const value = color.replace(/^#/, "");
  return value.length === 3 ? value.replace(/./g, digit => digit.repeat(2)) : value;
}

function renderSlide(
  pptx: Pptx, spec: SlideSpec, template: PptTemplate, number: number, visual?: GeneratedVisual,
): void {
  const slide = pptx.addSlide();
  const { palette, typography } = template;
  // PptxGenJS's LAYOUT_16x9 measures 10 by 5.625 inches.
  const x = 0.55;
  const fullWidth = 8.9;
  const bodyY = 1.67;
  const bodyHeight = 3.42;
  const fullImage = visual && spec.layout === "visual-showcase" && !spec.bullets?.length;
  const width = visual && !fullImage ? 4.05 : fullWidth;

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    slide.addShape(pptx.ShapeType.rect, { x, y, w, h, line: { transparency: 100 }, fill: { color: hex(color) } });
  };
  const text = (value: string, options: TextOptions) => {
    slide.addText(value, {
      margin: 0, fit: "shrink", valign: "middle", fontFace: typography.bodyFont,
      fontSize: 16, color: hex(palette.text), ...options,
    });
  };
  const heading = (value: string, options: TextOptions) => {
    text(value, { fontFace: typography.titleFont, bold: true, ...options });
  };
  const list = (items: string[], x: number, y: number, w: number, h: number) => {
    if (!items.length) return;
    text(items.map(item => `•  ${item}`).join("\n"), { x, y, w, h, valign: "top", paraSpaceAfter: 7 });
  };
  const steps = (items: string[], timeline: boolean) => {
    const rowHeight = Math.min(0.65, bodyHeight / Math.max(items.length, 1));
    if (timeline && items.length > 1) {
      rect(x + 0.12, bodyY + rowHeight / 2, 0.025, (items.length - 1) * rowHeight, palette.secondary);
    }
    items.forEach((item, index) => {
      const y = bodyY + index * rowHeight;
      const marker = Math.min(0.25, rowHeight);
      if (timeline) rect(x, y + (rowHeight - marker) / 2, marker, marker, palette.accent);
      else heading(String(index + 1).padStart(2, "0"), {
        x, y, w: 0.4, h: rowHeight, fontSize: 13, color: hex(palette.accent),
      });
      text(item, { x: x + 0.5, y, w: width - 0.5, h: rowHeight });
    });
  };

  slide.background = { color: hex(palette.background) };
  rect(x, 0.29, 0.46, 0.045, palette.accent);
  rect(x, 5.27, fullWidth, 0.02, palette.secondary);
  text(String(number).padStart(2, "0"), {
    x: 8.9, y: 5.33, w: 0.55, h: 0.19, align: "right", fontSize: 9, color: hex(palette.mutedText),
  });

  const bookend = spec.layout === "cover" || spec.layout === "closing";
  const titleY = bookend ? 1.68 : 0.46;
  const titleHeight = bookend ? 1.25 : 0.65;
  const align = spec.layout === "closing" && !visual ? "center" : "left";
  heading(spec.title, {
    x, y: titleY, w: bookend ? width : fullWidth, h: titleHeight, align, fontSize: bookend ? 38 : 28,
  });
  if (spec.subtitle) text(spec.subtitle, {
    x, y: titleY + titleHeight + 0.04, w: bookend ? width : fullWidth, h: 0.44, align,
    color: hex(palette.mutedText),
  });

  const bullets = spec.bullets ?? [];
  switch (spec.layout) {
    case "cover":
    case "closing":
      rect(align === "center" ? 4.7 : x, 3.55, 0.6, 0.05, palette.accent);
      list(bullets, x, 3.77, width, 1.32);
      break;
    case "agenda":
      steps(bullets, false);
      break;
    case "timeline":
      steps(bullets, true);
      break;
    case "content":
      list(bullets, x, bodyY, width, bodyHeight);
      break;
    case "visual-showcase":
      if (bullets.length) {
        rect(x, bodyY, width, bodyHeight, palette.surface);
        list(bullets, x + 0.2, bodyY + 0.2, width - 0.4, bodyHeight - 0.4);
      }
      break;
    case "two-column":
    case "comparison": {
      const columnWidth = (width - 0.24) / 2;
      const comparison = spec.layout === "comparison";
      const hasColumns = Boolean(spec.leftColumn || spec.rightColumn);
      const columnHeight = hasColumns && bullets.length ? 2.45 : bodyHeight;
      [spec.leftColumn, spec.rightColumn].forEach((column, index) => {
        if (!column) return;
        const left = x + index * (columnWidth + 0.24);
        if (comparison) rect(left, bodyY, columnWidth, columnHeight, palette.surface);
        rect(left + 0.14, bodyY + 0.12, 0.32, 0.04, index ? palette.accent : palette.primary);
        if (column.heading) heading(column.heading, {
          x: left + 0.14, y: bodyY + 0.25, w: columnWidth - 0.28, h: 0.4, fontSize: 18,
        });
        const inset = column.heading ? 0.76 : 0.25;
        list(column.items, left + 0.14, bodyY + inset, columnWidth - 0.28, columnHeight - inset - 0.12);
      });
      const offset = hasColumns ? columnHeight + 0.12 : 0;
      if (bullets.length) list(bullets, x, bodyY + offset, width, bodyHeight - offset);
      break;
    }
    case "big-stat": {
      const metrics = spec.metrics ?? [];
      const metricHeight = bullets.length ? 2.35 : bodyHeight;
      const columns = Math.min(metrics.length, visual ? 2 : 3);
      const cellWidth = width / Math.max(columns, 1);
      const cellHeight = metricHeight / Math.max(1, Math.ceil(metrics.length / Math.max(columns, 1)));
      metrics.forEach(({ value, label, delta }, index) => {
        const left = x + (index % columns) * cellWidth;
        const top = bodyY + Math.floor(index / columns) * cellHeight;
        heading(value, {
          x: left, y: top, w: cellWidth - 0.12, h: cellHeight * 0.55, fontSize: 38, color: hex(palette.accent),
        });
        text([label, delta].filter(Boolean).join("  ·  "), {
          x: left, y: top + cellHeight * 0.55, w: cellWidth - 0.12, h: cellHeight * 0.4, valign: "top",
        });
      });
      const offset = metrics.length ? metricHeight + 0.12 : 0;
      if (bullets.length) list(bullets, x, bodyY + offset, width, bodyHeight - offset);
      break;
    }
  }

  if (visual) {
    const boxX = fullImage ? x : x + width + 0.3;
    const boxWidth = x + fullWidth - boxX;
    const scale = Math.min(boxWidth / visual.width, bodyHeight / visual.height);
    const w = visual.width * scale;
    const h = visual.height * scale;
    slide.addImage({
      path: visual.pngPath, altText: visual.title, w, h,
      x: boxX + (boxWidth - w) / 2, y: bodyY + (bodyHeight - h) / 2,
    });
  }
  if (spec.speakerNotes) slide.addNotes(spec.speakerNotes);
}

export class PptxService {
  private readonly outputDir: string;
  private readonly templateService: TemplateService;
  private readonly visualService: VisualService;
  private readonly presentations = new Map<string, GeneratedPresentation>();

  constructor(options: PptxServiceOptions = {}) {
    this.outputDir = path.resolve(options.outputDir ?? path.resolve(process.cwd(), "data/generated/decks"));
    this.templateService = options.templateService ?? templateService;
    this.visualService = options.visualService ?? visualService;
  }

  async createPresentation(rawInput: CreatePresentationInput): Promise<GeneratedPresentation> {
    const input = createPresentationInputSchema.parse(rawInput);
    const template = this.templateService.getTemplateById(input.templateId) ??
      this.templateService.getTemplateById("exec-midnight");
    if (!template) throw new Error("Default presentation template exec-midnight is unavailable");

    const specs: SlideSpec[] = input.slides.length ? input.slides : [
      { layout: "cover", title: input.title, subtitle: input.subtitle },
      { layout: "closing", title: "Thank you" },
    ];
    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_16x9";
    pptx.title = input.title;
    pptx.author = input.author ?? "Slidecraft";
    pptx.subject = input.subtitle ?? input.title;

    const slides: PresentationSlidePreview[] = [];
    const visuals = new Map<string, GeneratedVisual>();
    for (const { autoVisual, ...spec } of specs) {
      let visual: GeneratedVisual | undefined;
      if (spec.visualId !== undefined) {
        visual = this.visualService.getVisualById(spec.visualId);
      } else if (autoVisual) {
        visual = await this.visualService.generateVisual({
          kind: autoVisual.kind, title: autoVisual.title ?? spec.title,
          templateId: template.id, data: autoVisual.data, aspectRatio: "16:9",
        });
      }
      const slideNumber = slides.length + 1;
      renderSlide(pptx, spec, template, slideNumber, visual);
      if (visual) visuals.set(visual.id, visual);
      slides.push(visual
        ? { ...spec, slideNumber, visualId: visual.id, visualFilename: visual.pngFilename, visualKind: visual.kind }
        : { ...spec, slideNumber });
    }

    const id = `deck_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
    const filename = `${id}.pptx`;
    const filePath = path.join(this.outputDir, filename);
    await mkdir(this.outputDir, { recursive: true });
    await pptx.writeFile({ fileName: filePath });

    const presentation: GeneratedPresentation = {
      id, title: input.title, subtitle: input.subtitle, author: input.author,
      templateId: template.id, templateName: template.name, templateNameZh: template.nameZh,
      palette: template.palette, slideCount: slides.length, filename, filePath,
      slides, visuals: [...visuals.values()], createdAt: new Date().toISOString(),
    };
    this.presentations.set(id, presentation);
    return presentation;
  }

  getPresentationById(id: string): GeneratedPresentation | undefined {
    return this.presentations.get(id);
  }

  listPresentations(): GeneratedPresentation[] {
    return [...this.presentations.values()];
  }

  getSafeFilePath(filename: string): string | null {
    return /^[a-zA-Z0-9_-]+\.pptx(?![\s\S])/.test(filename) ? path.join(this.outputDir, filename) : null;
  }
}

export const pptxService = new PptxService();
export default pptxService;
