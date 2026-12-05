import { mkdtempSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisualService } from "../src/services/visualService.js";
import { visualKindSchema } from "../src/types/ppt.js";

const outputDir = mkdtempSync(path.join(os.tmpdir(), "slidecraft-visuals-"));

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

afterAll(async () => {
  await rm(outputDir, { recursive: true, force: true });
});

describe("slide visuals", () => {
  it.each(visualKindSchema.options)("renders %s with empty data and writes both formats", async kind => {
    const service = new VisualService({ outputDir });
    const result = await service.generateVisual({ kind, title: "Project roadmap", data: [] });
    expect(result.id).toMatch(/^vis_[a-z0-9]+_[a-f0-9]{8}$/);
    expect(result.templateId).toBe("exec-midnight");
    expect(result.provider).toBe("procedural-svg");
    expect(result.svg).toMatch(/^<svg\b/);
    expect(await readFile(result.svgPath, "utf8")).toBe(result.svg);
    expect(new Resvg(result.svg, { font: { loadSystemFonts: false } }).render()).toMatchObject({ width: 960, height: 540 });
    const png = await readFile(result.pngPath);
    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(png.readUInt32BE(16)).toBe(result.width * 2);
    expect(png.readUInt32BE(20)).toBe(result.height * 2);
    expect(service.getVisualById(result.id)).toEqual(result);
    expect(service.listVisuals()).toEqual([result]);
    expect(service.getSafeFilePath(result.pngFilename)).toBe(result.pngPath);
    expect(service.getSafeFilePath(result.svgFilename)).toBe(result.svgPath);
  });

  it("escapes dynamic text and safely truncates long labels", async () => {
    const service = new VisualService({ outputDir });
    const unsafe = `<script>alert(1)</script> & "quotes" 'single'`;
    const result = await service.generateVisual({
      kind: "kpi-cards", title: unsafe, subtitle: unsafe,
      data: [{ label: unsafe, value: 4, unit: unsafe, description: unsafe }],
      prompt: "超长标签".repeat(100),
      aspectRatio: "4:3", templateId: "nordic-minimal", paletteOverride: { accent: "#FF00AA" },
    });
    const escaped = "&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot; &apos;single&apos;";
    expect(result.svg.split(escaped)).toHaveLength(5);
    expect(result.svg.split("&lt;script&gt;alert(1)")).toHaveLength(7);
    expect(result.svg).not.toContain("<script>");
    expect(result.svg).toContain("#FF00AA");
    expect(result.svg).toContain("#F7F6F0");
    expect(new Resvg(result.svg, { font: { loadSystemFonts: false } }).render()).toMatchObject({ width: 800, height: 600 });
    const long = await service.generateVisual({ kind: "process-flow", title: "Long label", data: [{ label: "超长标签".repeat(100) }] });
    expect(long.svg).toContain("…");
    expect(long.svg).not.toContain("超长标签".repeat(100));
  });

  it.each(["../secret.txt", "a/b.png", "a\\b.png", ".env", "../a.svg", "..\\a.png", "/a.png",
    "C:\\a.png", "a/../b.png", "%2e%2e%2fx.png", "foo\0.png",
    "vis_1_0123456789abcdef.svg\n"])("rejects unsafe filename %j", filename => {
    expect(new VisualService({ outputDir }).getSafeFilePath(filename)).toBeNull();
  });

  it("skips the image provider without a key and falls back on provider failure", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    const service = new VisualService({ outputDir, fetcher });
    const input = { kind: "hero-bg", title: "Demo", preferAiImage: true } as const;
    expect((await service.generateVisual(input)).provider).toBe("procedural-svg");
    expect(fetcher).not.toHaveBeenCalled();
    const withKey = new VisualService({ outputDir, fetcher, openAiApiKey: "test-key" });
    expect((await withKey.generateVisual(input)).provider).toBe("procedural-svg");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("saves the provider PNG unchanged alongside the square procedural SVG", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    const image = new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>').render().asPng();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: [{ b64_json: image.toString("base64") }] }));
    const service = new VisualService({ outputDir, fetcher });
    const result = await service.generateVisual({ kind: "hero-bg", title: "AI", preferAiImage: true, aspectRatio: "1:1" });
    expect(result.provider).toBe("openai-image");
    expect(result).toMatchObject({ width: 640, height: 640 });
    expect(result.svg).toContain('<radialGradient id="hero-core">');
    expect(await readFile(result.svgPath, "utf8")).toBe(result.svg);
    expect(await readFile(result.pngPath)).toEqual(image);
    expect(fetcher).toHaveBeenCalledWith("https://api.openai.com/v1/images/generations", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer test-key" }),
    }));
  });

  it("aborts a stalled provider request and generates a procedural image", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => new Promise(() => {}));
    const service = new VisualService({ outputDir, fetcher, openAiApiKey: "test-key" });
    const pending = service.generateVisual({ kind: "hero-bg", title: "Timeout", preferAiImage: true });
    const signal = fetcher.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(signal?.aborted).toBe(true);
    expect((await pending).provider).toBe("procedural-svg");
  });
});
