import { createHash } from "node:crypto";
import { z } from "zod";
import { curatedTemplates, renderTemplatePreviewSvg } from "../data/templates.js";
import {
  templateCategorySchema, templateSearchInputSchema, templateToneSchema,
  type PptTemplate, type TemplateSearchInput,
} from "../types/ppt.js";

export type TemplateSearchResultItem = {
  template: PptTemplate;
  score: number;
  matchedReasons: string[];
};

export type TemplateSearchResponse = {
  query: string;
  results: TemplateSearchResultItem[];
  total: number;
  sourcesUsed: PptTemplate["source"][];
  webSearchStatus: string;
};

type TemplateServiceOptions = { fetcher?: typeof fetch; webTimeoutMs?: number };
type SearchInput = z.output<typeof templateSearchInputSchema>;

const han = /\p{Script=Han}/u;
const words = /\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu;
const webTimeoutMs = 3500;
const repositorySchema = z.object({
  name: z.string().trim().min(1),
  html_url: z.string().url().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i),
  description: z.string().nullish(),
  topics: z.array(z.string()).optional(),
});
const repositorySearchSchema = z.object({ items: z.array(z.unknown()) });

function normalize(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase();
}

function matchStrength(value: string, token: string, bigrams: string[]): number {
  const normalized = normalize(value);
  if (normalized === token || normalized.match(words)?.includes(token)) return 1;
  if (han.test(token) && normalized.includes(token)) return 0.75;
  if (!bigrams.length) return 0;
  const matched = bigrams.filter(bigram => normalized.includes(bigram)).length;
  return 0.5 * matched / bigrams.length;
}

function rank(template: PptTemplate, tokens: string[]): TemplateSearchResultItem {
  if (!tokens.length) return { template, score: 1, matchedReasons: [] };

  const fields: [string, string[], number][] = [
    ["name", [template.name, template.nameZh], 8],
    ["tags", template.tags, 6],
    ["category", [template.category], 4],
    ["tone", [template.tone], 4],
    ["description", [template.description, template.descriptionZh], 2],
    ["sampleOutline", template.sampleOutline, 3],
  ];
  const matchedReasons: string[] = [];
  let score = 0;
  let coverage = 0;
  for (const token of tokens) {
    const characters = han.test(token) ? Array.from(token) : [];
    const bigrams = [...new Set(characters.slice(1).map((char, index) => characters[index] + char))];
    let tokenStrength = 0;
    for (const [field, values, weight] of fields) {
      const strength = Math.max(0, ...values.map(value => matchStrength(value, token, bigrams)));
      if (strength === 0) continue;
      score += weight * strength;
      tokenStrength = Math.max(tokenStrength, strength);
      matchedReasons.push(`${field}: ${token}`);
    }
    if (tokenStrength >= 0.75) coverage++;
  }
  if (tokens.length > 1 && coverage === tokens.length) score += 12;
  return { template, score, matchedReasons };
}

export class TemplateService {
  private readonly webTemplates = new Map<string, PptTemplate>();

  constructor(private readonly options: TemplateServiceOptions = {}) {}

  async searchTemplates(rawInput: TemplateSearchInput): Promise<TemplateSearchResponse> {
    const input = templateSearchInputSchema.parse(rawInput);
    const query = input.query.trim();
    const category = normalize(input.category ?? "");
    const tone = normalize(input.tone ?? "");
    const tokens = [...new Set(normalize(query).match(words) ?? [])];
    let webTemplates: PptTemplate[] = [];
    const sourcesUsed: TemplateSearchResponse["sourcesUsed"] = ["curated"];
    let webSearchStatus = "disabled";

    if (input.includeWebSearch &&
        (this.options.fetcher || process.env.ENABLE_WEB_TEMPLATE_SEARCH === "true")) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error("timed out"));
            controller.abort();
          }, this.options.webTimeoutMs ?? webTimeoutMs);
        });
        webTemplates = await Promise.race([this.fetchWebTemplates(input, controller.signal), timeout]);
        for (const template of webTemplates) this.webTemplates.set(template.id, template);
        sourcesUsed.push("web");
        webSearchStatus = webTemplates.length ? "success" : "no-results";
      } catch {
        webSearchStatus = controller.signal.aborted ? "fallback-curated: timed out" : "fallback-curated: request failed";
      } finally {
        clearTimeout(timer);
      }
    }

    const ranked = [...curatedTemplates, ...webTemplates]
      .filter(template => (!category || template.category === category) && (!tone || template.tone === tone))
      .map(template => rank(template, tokens))
      .sort((a, b) => b.score - a.score);
    const matches = ranked.filter(({ score, template }) => score > 0 || template.source === "web");
    const results = matches.length ? matches : ranked;
    return { query, results: results.slice(0, input.limit), total: results.length, sourcesUsed, webSearchStatus };
  }

  getTemplateById(id: string): PptTemplate | undefined {
    return curatedTemplates.find(template => template.id === id) ?? this.webTemplates.get(id);
  }

  listCategories(): Array<{ category: string; count: number }> {
    return templateCategorySchema.options.map(category => ({
      category,
      count: curatedTemplates.filter(template => template.category === category).length,
    }));
  }

  listTemplates(): readonly PptTemplate[] {
    return curatedTemplates;
  }

  private async fetchWebTemplates(input: SearchInput, signal: AbortSignal): Promise<PptTemplate[]> {
    const url = new URL("https://api.github.com/search/repositories");
    const searchTerms = [input.query, input.category ?? "", input.tone ?? ""]
      .flatMap(value => normalize(value).match(words) ?? []).join(" ").slice(0, 150);
    url.searchParams.set("q", `${searchTerms} powerpoint template`.trim());
    url.searchParams.set("per_page", String(input.limit));
    const response = await (this.options.fetcher ?? fetch)(url, {
      signal, redirect: "error", headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = repositorySearchSchema.safeParse(await response.json());
    if (!payload.success) throw new Error("invalid search response");

    const category = templateCategorySchema.safeParse(normalize(input.category ?? "")).data;
    const tone = templateToneSchema.safeParse(normalize(input.tone ?? "")).data;
    const base = curatedTemplates.find(template =>
      (!category || template.category === category) && (!tone || template.tone === tone)) ?? curatedTemplates[0];
    const templates = new Map<string, PptTemplate>();
    for (const item of payload.data.items) {
      const repository = repositorySchema.safeParse(item);
      if (!repository.success) continue;
      const { name, description, html_url: sourceUrl, topics } = repository.data;
      const id = `web-${createHash("sha256").update(sourceUrl.toLowerCase().replace(/\/$/, "")).digest("hex").slice(0, 20)}`;
      const title = name.replace(/[-_]+/g, " ").trim().slice(0, 160);
      if (!title) continue;
      const summary = description?.trim().slice(0, 500) ?? "";
      const template: PptTemplate = {
        ...base, id, name: title, nameZh: han.test(title) ? title : "网络模板参考",
        description: summary, descriptionZh: han.test(summary) ? summary : "打开来源链接查看模板详情。",
        category: category ?? base.category, tone: tone ?? base.tone,
        tags: topics ?? [], sampleOutline: [], source: "web", sourceUrl,
      };
      templates.set(id, { ...template, previewSvg: renderTemplatePreviewSvg(template) });
      if (templates.size >= input.limit) break;
    }
    return [...templates.values()];
  }
}

export const templateService = new TemplateService();
export default templateService;
