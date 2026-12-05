import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { curatedTemplates, escapeXml } from "../data/templates.js";
import {
  generateVisualInputSchema, type GeneratedVisual, type GenerateVisualInput,
  type PptTemplate, type TemplatePalette, type VisualDatum, type VisualKind,
} from "../types/ppt.js";
import templateService, { type TemplateService } from "./templateService.js";

const canvasWidth = 960;
const dimensions = { "16:9": [960, 540], "4:3": [800, 600], "1:1": [640, 640] } as const;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const numberFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });

function truncate(value: string, budget: number): string {
  let result = "";
  let used = 0;
  for (const character of value.trim().replace(/\s+/gu, " ")) {
    const size = /[^\u0000-\u00ff]|[MW@%]/u.test(character) ? 1 : 0.75;
    if (used + size > budget - 1) return result.trimEnd() + "…";
    result += character;
    used += size;
  }
  return result;
}

function rect(x: number, y: number, w: number, h: number, fill: string, radius = 0): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
}

function line(x: number, y: number, x2: number, y2: number, stroke: string, weight = 1): string {
  return `<path d="M${x} ${y}L${x2} ${y2}" stroke="${stroke}" stroke-width="${weight}" stroke-linecap="round"/>`;
}

function circle(x: number, y: number, radius: number, fill: string): string {
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
}

function label(x: number, y: number, value: string, fill: string, size: number,
  pixels: number, anchor = "start", weight = 400): string {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${escapeXml(truncate(value, pixels / size))}</text>`;
}

function valueLabel(datum: VisualDatum): string {
  if (datum.value === undefined) return "—";
  return [numberFormat.format(datum.value), datum.unit].filter(Boolean).join(" ");
}

function defaultData(kind: VisualKind): VisualDatum[] {
  switch (kind) {
    case "hero-bg": return [];
    case "bar-chart": return ["Research", "Prototype", "Pilot", "Launch"].map((label, i) => ({ label, value: [28, 46, 60, 82][i] }));
    case "line-chart": return [24, 39, 35, 59, 65, 84].map((value, i) => ({ label: `Period ${i + 1}`, value }));
    case "donut-chart": return ["Core", "Growth", "Exploration"].map((label, i) => ({ label, value: [48, 32, 20][i] }));
    case "kpi-cards": return [
      { label: "Reach", value: 12000, description: "People reached" },
      { label: "Engagement", value: 68, unit: "%", description: "Active participation" },
      { label: "Delivery", value: 24, unit: "days", description: "Time to completion" },
    ];
    case "process-flow": return [
      { label: "Discover", description: "Gather evidence" }, { label: "Define", description: "Set priorities" },
      { label: "Build", description: "Develop the solution" }, { label: "Refine", description: "Validate and iterate" },
    ];
    case "timeline": return [
      { label: "Kickoff", description: "Align the team" }, { label: "Pilot", description: "Test the approach" },
      { label: "Launch", description: "Roll out broadly" }, { label: "Review", description: "Measure impact" },
    ];
    case "matrix-2x2": return ["Plan next", "Prioritize", "Revisit later", "Quick wins"].map(label => ({ label }));
    case "architecture": return [
      { label: "Client", description: "Web and mobile applications" },
      { label: "Gateway", description: "Authentication and routing" },
      { label: "Services", description: "Business logic and processing" },
      { label: "Storage", description: "Persistent data and cache" },
    ];
    case "comparison-visual": return [
      { label: "Option A", value: 42, description: "Current approach" },
      { label: "Option B", value: 78, description: "Proposed approach" },
    ];
  }
}

type Artwork = (p: TemplatePalette, data: VisualDatum[]) => string;

function chartScale(data: VisualDatum[]) {
  const values = data.map(item => item.value ?? 0);
  const magnitude = Math.max(...values.map(Math.abs)) || 1;
  const scaled = values.map(value => value / magnitude);
  const low = Math.min(0, ...scaled);
  const high = Math.max(0, ...scaled) || (low === 0 ? 1 : 0);
  const span = high - low || 1;
  return { y: (value: number) => 425 - ((value / magnitude - low) / span) * 230, low, high, span, magnitude };
}

function chartGrid(p: TemplatePalette, scale: ReturnType<typeof chartScale>): string {
  return Array.from({ length: 5 }, (_, i) => {
    const y = 425 - i * 57.5;
    return line(124, y, 894, y, p.secondary) +
      label(104, y + 5, numberFormat.format((scale.low * (1 - i / 4) + scale.high * i / 4) * scale.magnitude), p.mutedText, 14, 50, "end");
  }).join("") + line(124, scale.y(0), 894, scale.y(0), p.mutedText, 2);
}

const barChart: Artwork = (p, input) => {
  const data = input.slice(0, 8);
  const scale = chartScale(data);
  const step = 770 / data.length;
  const barWidth = Math.min(88, step * 0.55);
  return chartGrid(p, scale) + data.map((item, i) => {
    const x = 124 + step * (i + 0.5);
    const y = scale.y(item.value ?? 0);
    const zero = scale.y(0);
    return rect(x - barWidth / 2, Math.min(y, zero), barWidth, Math.abs(y - zero), i === data.length - 1 ? p.accent : p.primary, 4) +
      label(x, y + (y > zero ? 18 : -10), valueLabel(item), p.text, 15, step - 8, "middle", 700) +
      label(x, 475, item.label, p.mutedText, 16, step - 8, "middle");
  }).join("");
};

const lineChart: Artwork = (p, input) => {
  const data = input.slice(0, 10);
  const scale = chartScale(data);
  const step = 770 / data.length;
  const points = data.map((datum, i) => ({ datum, x: 124 + step * (i + 0.5), y: scale.y(datum.value ?? 0) }));
  const curve = points.slice(1).reduce((path, { x, y }, i) => {
    const previous = points[i];
    const midX = (previous.x + x) / 2;
    return `${path}C${midX} ${previous.y} ${midX} ${y} ${x} ${y}`;
  }, `${points[0].x} ${points[0].y}`);
  return chartGrid(p, scale) +
    `<path d="M${curve}L${points.at(-1)!.x} ${scale.y(0)}H${points[0].x}Z" fill="${p.primary}" opacity=".16"/>
    <path d="M${curve}" fill="none" stroke="${p.primary}" stroke-width="5" stroke-linejoin="round"/>` +
    points.map(({ datum, x, y }, i) => circle(x, y, 8, p.background) +
      circle(x, y, 5, i === points.length - 1 ? p.accent : p.primary) +
      label(x, y - 14, valueLabel(datum), p.text, 14, step - 8, "middle", 700) +
      label(x, 475, datum.label, p.mutedText, 15, step - 8, "middle")).join("");
};

const donutChart: Artwork = (p, input) => {
  const data = input.slice(0, 5);
  const values = data.map(item => Math.max(0, item.value ?? 0));
  const max = Math.max(...values) || 1;
  const sum = values.reduce((total, value) => total + value / max, 0);
  const colors = [p.primary, p.accent, p.secondary, p.mutedText, p.text];
  let offset = 0;
  const circumference = 2 * Math.PI * 109;
  const ring = (color: string, attributes = "") =>
    `<circle cx="265" cy="317" r="109" fill="none" stroke="${color}" stroke-width="38" ${attributes}/>`;
  return ring(p.surface) + data.map((item, i) => {
    const percentage = sum ? values[i] / max / sum * 100 : 0;
    const length = Math.max(0, percentage / 100 * circumference - 4);
    const segment = percentage >= 100 ? ring(colors[i]) : length > 0
      ? ring(colors[i], `stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 265 317)"`)
      : "";
    offset += percentage / 100 * circumference;
    const y = 317 + (i - (data.length - 1) / 2) * 52;
    return segment + rect(463, y - 13, 14, 14, colors[i], 4) +
      label(494, y, item.label, p.text, 21, 266) +
      label(891, y, `${numberFormat.format(percentage)}%`, p.text, 22, 118, "end", 700) +
      line(463, y + 15, 893, y + 15, p.surface, 2);
  }).join("") +
    label(265, 322, numberFormat.format(sum * max), p.text, 36, 170, "middle", 700) +
    label(265, 356, "Total", p.mutedText, 17, 145, "middle");
};

const kpiCards: Artwork = (p, input) => {
  const data = input.slice(0, 4);
  const w = (840 - (data.length - 1) * 18) / data.length;
  const h = 202;
  return data.map((item, i) => {
    const x = 60 + i * (w + 18);
    const y = 220;
    return rect(x, y, w, h, p.surface, 15) + rect(x + 20, y + 19, w - 40, 4, i % 2 ? p.accent : p.primary, 2) +
      label(x + 20, y + 48, item.label, p.mutedText, 18, w - 40, "start", 700) +
      label(x + 20, y + 118, valueLabel(item), p.text, data.length === 4 ? 36 : 46, w - 40, "start", 700) +
      label(x + 20, y + h - 22, item.description ?? item.group ?? "", p.mutedText, 16, w - 40);
  }).join("");
};

const processFlow: Artwork = (p, input) => {
  const data = input.slice(0, 5);
  const w = (840 - (data.length - 1) * 26) / data.length;
  return data.map((item, i) => {
    const x = 60 + i * (w + 26);
    const connector = i === data.length - 1 ? "" :
      line(x + w + 3, 325, x + w + 22, 325, p.accent, 3) +
      `<path d="M${x + w + 16} 319l6 6-6 6" fill="none" stroke="${p.accent}" stroke-width="3"/>`;
    return rect(x, 245, w, 160, p.surface, 12) +
      circle(x + 30, 288, 14, i % 2 ? p.accent : p.primary) +
      label(x + 30, 293, String(i + 1), p.background, 14, 30, "middle", 700) +
      label(x + 16, 339, item.label, p.text, 21, w - 32, "start", 700) +
      label(x + 16, 371, item.description ?? "", p.mutedText, 14, w - 32) + connector;
  }).join("");
};

const timeline: Artwork = (p, input) => {
  const data = input.slice(0, 6);
  const step = 840 / data.length;
  return line(60, 322, 900, 322, p.secondary, 4) + data.map((item, i) => {
    const x = 60 + step * (i + 0.5);
    const above = i % 2 === 0;
    const y = above ? 241 : 411;
    return line(x, above ? 276 : 383, x, 322, p.secondary, 2) +
      circle(x, 322, 12, p.background) + circle(x, 322, 8, above ? p.primary : p.accent) +
      rect(x - step / 2 + 6, y - 28, step - 12, 68, p.surface, 10) +
      label(x, y, item.label, p.text, 20, step - 26, "middle", 700) +
      label(x, y + 23, item.description ?? (item.value === undefined ? "" : valueLabel(item)), p.mutedText, 15, step - 26, "middle");
  }).join("");
};

const matrix: Artwork = (p, input) => {
  const quadrants = ["High impact · high effort", "High impact · low effort",
    "Low impact · high effort", "Low impact · low effort"];
  return quadrants.map((quadrant, i) => {
    const x = 60 + (i % 2) * 426;
    const y = 179 + Math.floor(i / 2) * 152;
    const item = input[i];
    return rect(x, y, 414, 140, p.surface, 10) +
      rect(x + 19, y + 20, 28, 4, i === 1 ? p.accent : p.primary, 2) +
      label(x + 19, y + 51, quadrant, p.mutedText, 15, 376) +
      label(x + 19, y + 87, item?.label ?? "—", p.text, 26, 376, "start", 700) +
      label(x + 19, y + 115, item?.description ?? "", p.mutedText, 16, 376);
  }).join("") +
    label(480, 507, "Effort  ·  High to low →", p.mutedText, 15, 400, "middle") +
    `<g transform="rotate(-90 34 325)">${label(34, 325, "Impact  ·  Low to high →", p.mutedText, 15, 280, "middle")}</g>`;
};

const architecture: Artwork = (p, input) => {
  const data = input.slice(0, 5);
  const step = 290 / data.length;
  return line(179, 194, 179, 194 + step * (data.length - 1), p.secondary, 3) +
    data.map((item, i) => {
      const y = 194 + i * step;
      return circle(179, y, 10, p.background) + circle(179, y, 7, i ? p.primary : p.accent) +
        line(190, y, 220, y, p.secondary, 2) + rect(220, y - 24, 670, 48, p.surface, 8) +
        label(241, y + 7, item.label, p.text, 20, 290, "start", 700) +
        label(867, y + 6, item.description ?? item.group ?? "", p.mutedText, 16, 305, "end");
    }).join("");
};

const comparison: Artwork = (p, input) => {
  const data = input.slice(0, 2);
  const max = Math.max(...data.map(item => Math.abs(item.value ?? 0))) || 1;
  const w = (840 - (data.length - 1) * 16) / data.length;
  return data.map((item, i) => {
    const x = 60 + i * (w + 16);
    const color = i % 2 ? p.accent : p.primary;
    const chartWidth = (w - 40) / 2;
    const bar = chartWidth * ((item.value ?? 0) / max);
    const zero = x + 20 + chartWidth;
    return rect(x, 201, w, 260, p.surface, 12) + rect(x + 20, 224, 32, 4, color, 2) +
      label(x + 20, 264, item.label, p.text, 24, w - 40, "start", 700) +
      label(x + 20, 325, valueLabel(item), p.text, 42, w - 40, "start", 700) +
      rect(x + 20, 351, w - 40, 14, p.background, 7) + rect(Math.min(zero, zero + bar), 351, Math.abs(bar), 14, color, 5) +
      line(zero, 346, zero, 370, p.mutedText, 2) +
      label(x + 20, 412, item.description ?? item.group ?? "", p.mutedText, 17, w - 40);
  }).join("");
};

const hero: Artwork = (p, data) => {
  const rings = Array.from({ length: 8 }, (_, i) =>
    `<ellipse cx="716" cy="322" rx="${61 + i * 22}" ry="${39 + i * 11}" fill="none" stroke="${p.accent}" opacity="${0.75 - i * 0.075}" stroke-width="2"/>`).join("");
  return `<defs><linearGradient id="hero-wash" x2="100%" y2="100%"><stop stop-color="${p.surface}"/><stop offset="1" stop-color="${p.background}"/></linearGradient>
    <radialGradient id="hero-core"><stop stop-color="${p.accent}"/><stop offset="1" stop-color="${p.primary}"/></radialGradient></defs>
    ${rect(0, 0, canvasWidth, 540, "url(#hero-wash)")}
    <path d="M0 466Q240 407 439 451T960 373V540H0Z" fill="${p.secondary}" opacity=".33"/>
    <g transform="rotate(-28 716 322)">${rings}</g>
    ${circle(716, 322, 60, "url(#hero-core)")}${circle(832, 233, 8, p.accent)}${circle(583, 395, 5, p.primary)}
    ${data.slice(0, 3).map((item, i) =>
      rect(60, 308 + i * 45, 4, 18, p.accent, 2) +
      label(77, 324 + i * 45, [item.label, item.value === undefined ? item.description : valueLabel(item)]
        .filter(Boolean).join(" · "), p.text, 20, 390)).join("")}`;
};

const artwork: Record<VisualKind, Artwork> = {
  "hero-bg": hero, "bar-chart": barChart, "line-chart": lineChart, "donut-chart": donutChart,
  "kpi-cards": kpiCards, "process-flow": processFlow, timeline, "matrix-2x2": matrix,
  architecture, "comparison-visual": comparison,
};

function render(input: GenerateVisualInput, template: PptTemplate, p: TemplatePalette, width: number, height: number): string {
  const sample = !input.data?.length && input.kind !== "hero-bg";
  const data = input.data?.length ? input.data : defaultData(input.kind);
  const context = input.prompt?.trim() || input.title.trim();
  if (sample && context && (input.kind === "process-flow" || input.kind === "architecture" || input.kind === "timeline")) {
    data[0] = { ...data[0], description: context };
  }
  const subtitle = input.subtitle ?? input.prompt ?? "";
  const canvasHeight = height * canvasWidth / width;
  const offset = (canvasHeight - 540) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${canvasWidth} ${canvasHeight}" role="img">
    <title>${escapeXml(input.title)}</title>
    ${rect(0, 0, canvasWidth, canvasHeight, p.background)}
    <g font-family="${escapeXml(template.typography.bodyFont)}, Microsoft YaHei, PingFang SC, sans-serif">
      <g transform="translate(0 ${offset})">${artwork[input.kind](p, data)}</g>
      ${rect(60, 46, 45, 5, p.accent, 2.5)}
      <g font-family="${escapeXml(template.typography.titleFont)}, Microsoft YaHei, PingFang SC, sans-serif">${label(60, 106, input.title, p.text, 42, 840, "start", 700)}</g>
      ${label(60, 140, subtitle, p.mutedText, 19, 840)}
      ${sample ? label(900, canvasHeight - 24, "Illustrative example", p.mutedText, 14, 160, "end") : ""}
    </g>
  </svg>`;
}

type VisualServiceOptions = {
  outputDir?: string;
  templateService?: TemplateService;
  fetcher?: typeof fetch;
  openAiApiKey?: string;
};

export class VisualService {
  private readonly outputDir: string;
  private readonly templateService: TemplateService;
  private readonly fetcher?: typeof fetch;
  private readonly openAiApiKey?: string;
  private readonly visuals = new Map<string, GeneratedVisual>();

  constructor(options: VisualServiceOptions = {}) {
    this.outputDir = path.resolve(options.outputDir ?? path.resolve(process.cwd(), "data/generated/visuals"));
    this.templateService = options.templateService ?? templateService;
    this.fetcher = options.fetcher;
    this.openAiApiKey = options.openAiApiKey;
  }

  async generateVisual(rawInput: GenerateVisualInput): Promise<GeneratedVisual> {
    const input = generateVisualInputSchema.parse(rawInput);
    const template = this.templateService.getTemplateById(input.templateId ?? "exec-midnight") ?? curatedTemplates[0];
    const palette = { ...template.palette, ...Object.fromEntries(
      Object.entries(input.paletteOverride ?? {}).filter(([, value]) => value !== undefined),
    ) };
    const [width, height] = dimensions[input.aspectRatio ?? "16:9"];
    const svg = render(input, template, palette, width, height);
    const ai = await this.tryAiImage(input, palette);
    const png = ai ?? new Resvg(svg, { fitTo: { mode: "width", value: width * 2 } }).render().asPng();
    const id = `vis_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
    const pngFilename = `${id}.png`;
    const svgFilename = `${id}.svg`;
    const pngPath = this.getSafeFilePath(pngFilename)!;
    const svgPath = this.getSafeFilePath(svgFilename)!;
    await mkdir(this.outputDir, { recursive: true });
    const writes = await Promise.allSettled([
      writeFile(svgPath, svg, { flag: "wx" }), writeFile(pngPath, png, { flag: "wx" }),
    ]);
    const failure = writes.find(result => result.status === "rejected");
    if (failure?.status === "rejected") {
      // Keep a pre-existing file if a generated ID collides.
      const paths = [svgPath, pngPath];
      await Promise.allSettled(writes.flatMap((result, i) => {
        if (result.status === "rejected" && (result.reason as NodeJS.ErrnoException)?.code === "EEXIST") return [];
        return [unlink(paths[i])];
      }));
      throw failure.reason;
    }
    const visual: GeneratedVisual = {
      id, kind: input.kind, title: input.title, templateId: template.id, width, height,
      svg, pngFilename, svgFilename, pngPath, svgPath,
      provider: ai ? "openai-image" : "procedural-svg", createdAt: new Date().toISOString(),
    };
    this.visuals.set(id, visual);
    return visual;
  }

  getVisualById(id: string): GeneratedVisual | undefined {
    return this.visuals.get(id);
  }

  listVisuals(): GeneratedVisual[] {
    return [...this.visuals.values()];
  }

  getSafeFilePath(filename: string): string | null {
    if (!/^[a-zA-Z0-9_-]+\.(svg|png)(?![\s\S])/.test(filename)) return null;
    return path.resolve(this.outputDir, filename);
  }

  private async tryAiImage(input: GenerateVisualInput, palette: TemplatePalette): Promise<Buffer | undefined> {
    const apiKey = this.openAiApiKey ?? process.env.OPENAI_API_KEY;
    if (input.preferAiImage !== true || !apiKey) return undefined;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<undefined>(resolve => {
        timer = setTimeout(() => {
          resolve(undefined);
          controller.abort();
        }, 60_000);
      });
      return await Promise.race([this.fetchAiPng(input, palette, apiKey, controller.signal), timeout]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchAiPng(
    input: GenerateVisualInput, palette: TemplatePalette, apiKey: string, signal: AbortSignal,
  ): Promise<Buffer | undefined> {
    const size = { "16:9": "1536x864", "4:3": "1536x1152", "1:1": "1024x1024" } as const;
    const response = await (this.fetcher ?? fetch)("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      redirect: "error",
      signal,
      body: JSON.stringify({
        model: "gpt-image-2", output_format: "png", size: size[input.aspectRatio ?? "16:9"],
        prompt: [
          `Create a polished presentation visual. Format: ${input.kind}. Title: ${input.title}.`,
          input.subtitle, input.prompt, `Theme colors: ${Object.values(palette).join(", ")}.`,
          input.data?.length ? `Use these data faithfully: ${JSON.stringify(input.data)}` : "",
          "Keep important detail away from the edges.",
        ].filter(Boolean).join("\n"),
      }),
    });
    if (!response.ok) return undefined;
    const result = await response.json() as { data?: { b64_json?: unknown }[] };
    const encoded = result.data?.[0]?.b64_json;
    if (typeof encoded !== "string") return undefined;
    const image = Buffer.from(encoded, "base64");
    if (image.length < 45 || !image.subarray(0, 8).equals(pngSignature) ||
        image.subarray(12, 16).toString() !== "IHDR" ||
        image.subarray(-8, -4).toString() !== "IEND") return undefined;
    return image;
  }
}

export const visualService = new VisualService();
export default visualService;
