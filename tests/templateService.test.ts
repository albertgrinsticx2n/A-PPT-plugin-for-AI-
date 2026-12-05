import { Resvg } from "@resvg/resvg-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { curatedTemplates, renderTemplatePreviewSvg } from "../src/data/templates.js";
import { TemplateService } from "../src/services/templateService.js";
import { pptTemplateSchema } from "../src/types/ppt.js";

afterEach(() => vi.unstubAllEnvs());

describe("template search", () => {
  it.each([
    ["科技 发布会", "silicon-keynote"],
    ["融资 BP", "startup-pitch"],
    ["学术答辩", "academic-slate"],
    ["DATA report", "data-pulse"],
    ["minimal pitch", "nordic-minimal"],
  ])("ranks %s by bilingual relevance", async (query, id) => {
    const { results, total, sourcesUsed } = await new TemplateService().searchTemplates({ query });
    expect(results[0]).toMatchObject({ template: { id }, score: expect.any(Number) });
    expect(results[0].matchedReasons.length).toBeGreaterThan(0);
    expect(total).toBeGreaterThanOrEqual(results.length);
    expect(sourcesUsed).toEqual(["curated"]);
  });

  it("filters by category and tone before applying the limit", async () => {
    const service = new TemplateService();
    const filtered = await service.searchTemplates({ query: "", category: "TECH", tone: "bold" });
    expect(filtered.results.map(({ template }) => template.id)).toEqual(["cyber-neon"]);
    expect((await service.searchTemplates({ query: "", limit: 2 })).total).toBe(curatedTemplates.length);
    expect((await service.searchTemplates({ query: "" })).results).toHaveLength(6);
    await expect(service.searchTemplates({ query: "", limit: 13 })).rejects.toThrow();
    expect(service.listCategories()).toHaveLength(8);
    expect(service.getTemplateById("exec-midnight")?.nameZh).toBe("深蓝商务汇报");
    expect(service.getTemplateById("unknown")).toBeUndefined();
  });

  it("renders every preview to a valid 320 by 180 image with escaped text", () => {
    expect(curatedTemplates.length).toBeGreaterThanOrEqual(10);
    expect(new Set(curatedTemplates.map(template => template.id)).size).toBe(curatedTemplates.length);
    for (const template of curatedTemplates) {
      expect(pptTemplateSchema.safeParse(template).success).toBe(true);
      expect(new Resvg(template.previewSvg, { font: { loadSystemFonts: false } }).render()).toMatchObject({ width: 320, height: 180 });
      for (const color of Object.values(template.palette)) expect(template.previewSvg).toContain(color);
    }
    const unsafe = renderTemplatePreviewSvg({ ...curatedTemplates[0], name: '<script>&"\'>', nameZh: '<script>&"\'>',
      typography: { ...curatedTemplates[0].typography, titleFont: '"&' } });
    expect(unsafe).toContain("&lt;script&gt;&amp;&quot;&apos;&gt;");
    expect(unsafe).not.toContain("<script>");
    expect(() => new Resvg(unsafe, { font: { loadSystemFonts: false } }).render()).not.toThrow();
  });

  it("requires opt-in and falls back on adapter failure", async () => {
    vi.stubEnv("ENABLE_WEB_TEMPLATE_SEARCH", "false");
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    const service = new TemplateService({ fetcher });
    await service.searchTemplates({ query: "pitch" });
    expect(fetcher).not.toHaveBeenCalled();
    const disabled = await new TemplateService().searchTemplates({ query: "pitch", includeWebSearch: true });
    expect(disabled.webSearchStatus).toMatch(/disabled/i);
    const result = await service.searchTemplates({ query: "pitch", includeWebSearch: true });
    expect(result.webSearchStatus).toMatch(/fallback-curated/i);
    expect(result.sourcesUsed).toEqual(["curated"]);
    expect(result.results[0].template.id).toBe("startup-pitch");
  });

  it("times out an unresponsive adapter and aborts its signal", async () => {
    const fetcher = vi.fn<typeof fetch>(() => new Promise<never>(() => {}));
    const service = new TemplateService({ fetcher, webTimeoutMs: 10 });
    const result = await service.searchTemplates({ query: "data", includeWebSearch: true });
    expect(result.webSearchStatus).toMatch(/timed out/i);
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it("merges mocked repository search results and resolves their templates by ID", async () => {
    const sourceUrl = "https://github.com/example/orbit";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ items: [
      { name: "Orbit & Space", html_url: sourceUrl, description: "Orbital research template" },
    ] }));
    const service = new TemplateService({ fetcher });
    const result = await service.searchTemplates({ query: "orbit", includeWebSearch: true });
    expect(result.sourcesUsed).toEqual(["curated", "web"]);
    const { template } = result.results[0];
    expect(template).toMatchObject({ name: "Orbit & Space", source: "web", sourceUrl });
    expect(template.previewSvg).toContain("Orbit &amp; Space");
    expect(service.getTemplateById(template.id)?.name).toBe("Orbit & Space");
    expect(new URL(String(fetcher.mock.calls[0][0])).searchParams.get("q")).toBe("orbit powerpoint template");
  });
});
