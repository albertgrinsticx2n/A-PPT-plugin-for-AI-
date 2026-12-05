import type { PptTemplate, TemplatePalette } from "../types/ppt.js";

export function escapeXml(value: string): string {
  return value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
    })[character]!);
}

type Design = Pick<PptTemplate, "id" | "name" | "nameZh" | "category" | "tone" |
  "description" | "descriptionZh" | "tags" | "recommendedLayouts" | "sampleOutline">;

function define(design: Design, colors: string[], titleFont: string, bodyFont: string): PptTemplate {
  const [primary, secondary, accent, background, surface, text, mutedText] = colors;
  const template: PptTemplate = {
    ...design, aspectRatio: "16:9", source: "curated", previewSvg: "",
    palette: { primary, secondary, accent, background, surface, text, mutedText },
    typography: { titleFont, bodyFont, monoFont: "Consolas" },
  };
  return { ...template, previewSvg: renderTemplatePreviewSvg(template) };
}

export const curatedTemplates: readonly PptTemplate[] = [
  define({
    id: "exec-midnight", name: "Executive Midnight", nameZh: "深蓝商务汇报", category: "business", tone: "formal",
    description: "A midnight navy boardroom theme with structured scorecards and restrained brass accents.",
    descriptionZh: "午夜蓝搭配克制的黄铜色强调线，适合董事会汇报、经营复盘与年度战略。",
    tags: ["board meeting", "executive summary", "strategy", "quarterly review", "董事会", "商务汇报", "经营复盘", "年度战略"],
    recommendedLayouts: ["cover", "agenda", "big-stat", "comparison", "closing"],
    sampleOutline: ["Executive summary", "Quarterly scorecard", "Strategic risks", "Decisions requested"],
  }, ["#7398D9", "#304C76", "#E7BE76", "#101C30", "#1B2D48", "#F4F7FF", "#B0BFDA"], "Aptos Display", "Aptos"),
  define({
    id: "silicon-keynote", name: "Silicon Keynote", nameZh: "科技产品发布会", category: "tech", tone: "modern",
    description: "A cinematic technology keynote with luminous blue gradients and room for full-bleed product reveals.",
    descriptionZh: "电光蓝渐变与大幅画面突出产品亮相、技术亮点和现场演示。",
    tags: ["technology", "product launch", "keynote", "demo", "科技", "发布会", "产品发布", "现场演示"],
    recommendedLayouts: ["cover", "visual-showcase", "big-stat", "timeline", "closing"],
    sampleOutline: ["Opening reveal", "What changed", "Live demo", "Availability"],
  }, ["#718AFF", "#3142AA", "#73F1FA", "#0C1028", "#191F49", "#F7F8FF", "#B6C0E6"], "Bahnschrift", "Segoe UI"),
  define({
    id: "nordic-minimal", name: "Nordic Minimal", nameZh: "极简留白风", category: "minimal", tone: "minimal",
    description: "An airy, understated design for a minimal pitch, portfolio review or studio introduction.",
    descriptionZh: "暖白底色与纤细分隔线留出呼吸感，适合极简提案、作品集与设计评审。",
    tags: ["minimal pitch", "white space", "portfolio", "clean", "极简", "留白", "提案", "作品集"],
    recommendedLayouts: ["cover", "two-column", "visual-showcase", "closing"],
    sampleOutline: ["Premise", "Selected work", "Design principles", "Next step"],
  }, ["#38564F", "#9BAEA1", "#AA6144", "#F7F6F0", "#E9EDE7", "#232F2A", "#52665C"], "Century Gothic", "Aptos"),
  define({
    id: "data-pulse", name: "Data Pulse", nameZh: "数据分析与增长报告", category: "data", tone: "modern",
    description: "A data report built around growth metrics, analytical comparisons and dense but readable charts.",
    descriptionZh: "以指标卡、趋势图和分组对比呈现业务增长、漏斗分析和实验结果。",
    tags: ["data report", "analytics", "growth", "dashboard", "数据分析", "增长报告", "指标", "实验结果"],
    recommendedLayouts: ["big-stat", "comparison", "two-column", "timeline"],
    sampleOutline: ["Headline metrics", "Trend analysis", "Segment breakdown", "Actions"],
  }, ["#176B8B", "#3D849B", "#D6642B", "#EDF6FA", "#D9EAF2", "#122D42", "#486476"], "Aptos Display", "Segoe UI"),
  define({
    id: "academic-slate", name: "Academic Slate", nameZh: "学术答辩与论文报告", category: "academic", tone: "formal",
    description: "A slate-and-paper thesis defense theme with serif titles and space for methods, evidence and citations.",
    descriptionZh: "石板蓝与纸白构成稳重的学术答辩版式，便于讲解研究方法、实验结果与文献。",
    tags: ["thesis defense", "research", "methodology", "conference", "学术答辩", "论文报告", "研究方法", "文献"],
    recommendedLayouts: ["agenda", "content", "two-column", "comparison", "closing"],
    sampleOutline: ["Research question", "Related work", "Methodology", "Results and limitations"],
  }, ["#374C6A", "#74839A", "#865142", "#FBFAF7", "#E9EDF2", "#202839", "#526077"], "Cambria", "Aptos"),
  define({
    id: "editorial-warm", name: "Editorial Warm", nameZh: "杂志叙事与品牌提案", category: "editorial", tone: "warm",
    description: "Magazine-inspired storytelling with oversized serif headlines, warm terracotta and asymmetric imagery.",
    descriptionZh: "暖陶色、醒目的衬线标题与不对称图文，适合品牌提案和杂志式叙事。",
    tags: ["brand story", "magazine", "campaign", "art direction", "品牌提案", "杂志叙事", "营销方案", "视觉叙事"],
    recommendedLayouts: ["cover", "visual-showcase", "two-column", "closing"],
    sampleOutline: ["Brand narrative", "Audience insight", "Creative direction", "Campaign rollout"],
  }, ["#843E33", "#CB8F73", "#AC5D27", "#FFF2E5", "#F3DACC", "#452721", "#715047"], "Georgia", "Aptos"),
  define({
    id: "startup-pitch", name: "Startup Pitch", nameZh: "融资路演BP", category: "business", tone: "bold",
    description: "A high-energy investor pitch deck that foregrounds traction, market opportunity and the fundraising ask.",
    descriptionZh: "高对比路演设计，把融资诉求、市场机会、商业模式和增长证据放在显眼位置。",
    tags: ["pitch deck", "fundraising", "investment", "BP", "融资", "路演", "商业计划书", "投资人"],
    recommendedLayouts: ["cover", "big-stat", "comparison", "timeline", "closing"],
    sampleOutline: ["Problem and solution", "Market opportunity", "Traction", "Fundraising ask"],
  }, ["#582BB4", "#8964D9", "#FFB540", "#F4EDFF", "#E6D8FC", "#271448", "#5B4778"], "Arial Black", "Aptos"),
  define({
    id: "cyber-neon", name: "Cyber Neon", nameZh: "AI前沿与黑客松", category: "tech", tone: "bold",
    description: "A terminal-inspired theme for AI research demos and hackathons, with electric green traces on charcoal.",
    descriptionZh: "炭黑、荧光绿与网格线呼应终端界面，适合黑客松、AI前沿分享与工程演示。",
    tags: ["AI", "hackathon", "developer demo", "architecture", "人工智能", "黑客松", "工程演示", "系统架构"],
    recommendedLayouts: ["cover", "visual-showcase", "two-column", "comparison"],
    sampleOutline: ["Challenge", "System architecture", "Prototype demo", "Benchmark"],
  }, ["#88F3A0", "#277253", "#CDB3FF", "#101915", "#1A2B23", "#ECFFF1", "#A4C4B3"], "Consolas", "Segoe UI"),
  define({
    id: "guochao-ink", name: "Ink & Vermilion", nameZh: "新中式水墨国潮", category: "creative", tone: "warm",
    description: "Ink washes, rice-paper tones and a vermilion seal for heritage, exhibitions and cultural storytelling.",
    descriptionZh: "宣纸底色、远山墨韵与朱砂印章，适合文化展览、非遗介绍与国潮品牌故事。",
    tags: ["heritage", "ink", "exhibition", "culture", "新中式", "水墨", "国潮", "非遗"],
    recommendedLayouts: ["cover", "visual-showcase", "timeline", "closing"],
    sampleOutline: ["Origin story", "Craft and materials", "Contemporary interpretation", "Exhibition plan"],
  }, ["#3B4843", "#859288", "#AC3832", "#F6EFE0", "#EAE2D2", "#282824", "#5C6357"], "SimSun", "Microsoft YaHei"),
  define({
    id: "eco-botanical", name: "Eco Botanical", nameZh: "ESG与可持续发展", category: "product", tone: "warm",
    description: "Botanical shapes and muted greens frame sustainability targets, circular products and ESG impact.",
    descriptionZh: "以植物曲线与柔和绿调呈现可持续产品、减排目标、循环设计和ESG影响。",
    tags: ["ESG", "sustainability", "climate", "circular economy", "可持续发展", "减排", "循环经济", "碳中和"],
    recommendedLayouts: ["cover", "big-stat", "timeline", "visual-showcase"],
    sampleOutline: ["Impact baseline", "Circular product strategy", "Targets and milestones", "Measured outcomes"],
  }, ["#31654D", "#76A27A", "#956622", "#F1F5E5", "#DCE9D3", "#243D30", "#4D6956"], "Georgia", "Aptos"),
];

function previewArtwork(id: string, p: TemplatePalette): string {
  switch (id) {
    case "exec-midnight":
      return `<path d="M206 0H320V180H164Z" fill="${p.surface}"/><path d="M220 34H290M210 49H277M200 64H265" stroke="${p.secondary}" stroke-width="5"/>`;
    case "silicon-keynote":
      return `<defs><radialGradient id="glow"><stop stop-color="${p.primary}"/><stop offset=".75" stop-color="${p.surface}"/><stop offset="1" stop-color="${p.background}"/></radialGradient></defs><circle cx="268" cy="76" r="91" fill="url(#glow)"/><circle cx="266" cy="73" r="43" fill="none" stroke="${p.accent}" opacity=".7"/>`;
    case "nordic-minimal":
      return `<path d="M214 20H297V139H214Z" fill="${p.surface}"/><circle cx="255" cy="79" r="24" fill="${p.secondary}"/><path d="M24 35H297" stroke="${p.secondary}"/>`;
    case "data-pulse":
      return `<rect x="190" y="39" width="107" height="95" rx="8" fill="${p.surface}"/><path d="M204 113V92H220V113ZM229 113V78H245V113ZM254 113V59H270V113Z" fill="${p.primary}"/><path d="M201 92L227 81 252 87 283 52" fill="none" stroke="${p.accent}" stroke-width="2"/>`;
    case "academic-slate":
      return `<path d="M0 0H320V13H0ZM0 155H320V180H0Z" fill="${p.primary}"/><rect x="225" y="37" width="70" height="91" fill="${p.surface}"/><path d="M235 57H284M235 68H276M235 79H284M235 90H264" stroke="${p.secondary}" stroke-width="2"/>`;
    case "editorial-warm":
      return `<path d="M180 0H320V143H214Z" fill="${p.surface}"/><circle cx="280" cy="47" r="45" fill="${p.secondary}"/><path d="M225 132Q245 51 320 90V143Z" fill="${p.primary}"/>`;
    case "startup-pitch":
      return `<path d="M201 0H320V149H168Z" fill="${p.surface}"/><path d="M219 0H320V141H182Z" fill="${p.primary}"/><path d="M210 114L239 84 252 97 284 61M263 61H284V82" fill="none" stroke="${p.accent}" stroke-width="6"/>`;
    case "cyber-neon":
      return `<defs><pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${p.surface}"/><path d="M14 0H0V14" fill="none" stroke="${p.secondary}"/></pattern></defs><path d="M197 12H320V143H197Z" fill="url(#grid)"/><path d="M199 97H228L244 58H275L288 36H320" fill="none" stroke="${p.primary}" stroke-width="3"/>`;
    case "guochao-ink":
      return `<circle cx="267" cy="69" r="38" fill="${p.surface}"/><path d="M130 145Q209 119 244 71Q278 92 320 44V146Z" fill="${p.secondary}"/><path d="M181 145Q238 129 280 104Q304 104 320 92V146Z" fill="${p.primary}"/><rect x="280" y="27" width="16" height="16" fill="${p.accent}"/>`;
    case "eco-botanical":
      return `<circle cx="265" cy="83" r="54" fill="${p.surface}"/><path d="M230 120Q211 75 264 55Q268 95 230 120ZM246 121Q258 75 298 70Q304 113 246 121Z" fill="${p.secondary}"/><path d="M222 133L258 72M246 122L285 84" stroke="${p.primary}" fill="none"/>`;
    default:
      return `<rect x="207" y="23" width="89" height="111" rx="10" fill="${p.surface}"/><circle cx="252" cy="74" r="26" fill="${p.secondary}"/>`;
  }
}

export function renderTemplatePreviewSvg(template: Pick<PptTemplate, "id" | "name" | "nameZh" | "palette" | "typography">): string {
  const p = template.palette;
  const name = escapeXml(template.name);
  const font = escapeXml(template.typography.titleFont);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180" role="img">
  <title>${name}</title><rect width="320" height="180" fill="${p.background}"/>
  ${previewArtwork(template.id, p)}
  <rect x="22" y="54" width="30" height="4" rx="2" fill="${p.accent}"/>
  <text x="22" y="84" fill="${p.text}" font-family="${font}, sans-serif" font-size="16" font-weight="bold">${escapeXml(Array.from(template.name).slice(0, 23).join(""))}</text>
  <text x="22" y="105" fill="${p.mutedText}" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="9">${escapeXml(Array.from(template.nameZh).slice(0, 16).join(""))}</text>
  <rect x="22" y="122" width="91" height="3" rx="1.5" fill="${p.primary}"/>
  <rect x="22" y="132" width="65" height="2" rx="1" fill="${p.secondary}"/>
  </svg>`;
}
