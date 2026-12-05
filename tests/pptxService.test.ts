import { mkdtempSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { PptxService } from "../src/services/pptxService.js";
import { TemplateService } from "../src/services/templateService.js";
import { VisualService } from "../src/services/visualService.js";
import type { SlideSpec } from "../src/types/ppt.js";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "slidecraft-pptx-"));
const outputDir = path.join(tempDir, "decks");

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe("PptxService", () => {
  it("writes all nine layouts with referenced and inline visuals and stores the slide previews", async () => {
    const templateService = new TemplateService();
    const visualService = new VisualService({ outputDir: path.join(tempDir, "visuals"), templateService });
    const service = new PptxService({ outputDir, templateService, visualService });
    const chart = await visualService.generateVisual({
      kind: "bar-chart", title: "Adoption by quarter", aspectRatio: "4:3",
    });
    const template = templateService.getTemplateById("exec-midnight")!;
    const slides: SlideSpec[] = [
      { layout: "cover", title: "Product review", subtitle: "Quarterly update", speakerNotes: "Introduce the team." },
      { layout: "agenda", title: "Agenda", bullets: ["Adoption", "Next steps"] },
      { layout: "content", title: "Adoption", bullets: ["More teams joined this quarter."], visualId: chart.id },
      {
        layout: "two-column", title: "Highlights",
        leftColumn: { heading: "Completed", items: ["Pilot"] }, rightColumn: { heading: "Next", items: ["Launch"] },
      },
      { layout: "big-stat", title: "Activation", metrics: [{ label: "Active users", value: "68%", delta: "+8 pp" }] },
      {
        layout: "visual-showcase", title: "Rollout plan",
        autoVisual: { kind: "process-flow", data: [{ label: "Pilot" }, { label: "Launch" }] },
      },
      { layout: "timeline", title: "Milestones", bullets: ["June: Pilot", "July: Launch"] },
      {
        layout: "comparison", title: "Options",
        leftColumn: { heading: "Option A", items: ["Phased"] }, rightColumn: { heading: "Option B", items: ["Full rollout"] },
      },
      { layout: "closing", title: "Thank you" },
    ];

    const deck = await service.createPresentation({
      title: "Product review", subtitle: "Quarterly update", author: "Product team",
      templateId: template.id, slides,
    });
    expect(deck).toMatchObject({
      title: "Product review", subtitle: "Quarterly update", author: "Product team",
      templateId: template.id, templateName: template.name, templateNameZh: template.nameZh,
      palette: template.palette, slideCount: slides.length,
    });
    expect(deck.id).toMatch(/^deck_[a-z0-9]+_[a-f0-9]{8}$/);
    expect(deck.filename).toBe(`${deck.id}.pptx`);
    expect(deck.filePath).toBe(path.join(outputDir, deck.filename));
    const file = await readFile(deck.filePath);
    expect(file.byteLength).toBeGreaterThan(4);
    expect([...file.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);

    expect(deck.visuals).toHaveLength(2);
    const [referenced, inline] = deck.visuals;
    expect(referenced).toEqual(chart);
    expect(inline).toMatchObject({ kind: "process-flow", title: "Rollout plan", templateId: template.id });
    const previews = slides.map(({ autoVisual, ...spec }, index) => {
      const visual = autoVisual ? inline : spec.visualId ? chart : undefined;
      return visual
        ? { ...spec, slideNumber: index + 1, visualId: visual.id, visualFilename: visual.pngFilename, visualKind: visual.kind }
        : { ...spec, slideNumber: index + 1 };
    });
    expect(service.getPresentationById(deck.id)).toEqual({ ...deck, slides: previews });
    expect(service.listPresentations()).toEqual([deck]);
  });

  it("creates a cover and closing slide for empty input and validates file paths", async () => {
    const service = new PptxService({ outputDir });
    const deck = await service.createPresentation({ title: "Empty outline", templateId: "unknown", slides: [] });

    expect(deck.templateId).toBe("exec-midnight");
    expect(deck.slideCount).toBe(2);
    expect(deck.slides.map(slide => slide.layout)).toEqual(["cover", "closing"]);
    expect(service.getSafeFilePath(deck.filename)).toBe(deck.filePath);
    for (const filename of ["../x.pptx", "a/b.pptx", "a\\b.pptx", "foo.txt", "x.pptx\n"]) {
      expect(service.getSafeFilePath(filename)).toBeNull();
    }
  });
});
