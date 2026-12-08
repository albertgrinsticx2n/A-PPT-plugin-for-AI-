import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { afterAll, expect, it } from "vitest";

const outputRoot = mkdtempSync(path.join(os.tmpdir(), "slidecraft-stdio-"));
afterAll(() => rm(outputRoot, { recursive: true, force: true }));

it("serves MCP over stdio and saves a PowerPoint deck with an offline preview", async () => {
  const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "src/mcp/stdio.ts"], {
    env: { ...process.env, SLIDECRAFT_OUTPUT_DIR: outputRoot },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
  const exit = new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const responses = lines[Symbol.asyncIterator]();
  const deadline = setTimeout(() => child.kill(), 15_000);

  let requestId = 0;
  async function rpc(method: string, params?: Record<string, unknown>) {
    const id = ++requestId;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    const response = await responses.next();
    expect(response.done, stderr).toBe(false);
    const message = JSON.parse(response.value);
    expect(message).toMatchObject({ jsonrpc: "2.0", id });
    expect(message.error).toBeUndefined();
    return message.result;
  }

  try {
    const initialized = await rpc("initialize", {
      protocolVersion: "2025-03-26", capabilities: {},
      clientInfo: { name: "stdio-integration-test", version: "1.0.0" },
    });
    expect(initialized.serverInfo.name).toBe("slidecraft-chatgpt-plugin");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

    const { tools } = await rpc("tools/list");
    expect(tools.map(({ name }: { name: string }) => name).sort()).toEqual([
      "create_presentation", "generate_slide_visual", "get_presentation_status", "get_template_detail", "search_templates",
    ]);

    const query = "科技 发布会";
    const search = await rpc("tools/call", { name: "search_templates", arguments: { query } });
    expect(search.structuredContent).toMatchObject({ mode: "templates", query });
    expect(search.structuredContent.templates.length).toBeGreaterThan(0);

    const deck = await rpc("tools/call", {
      name: "create_presentation",
      arguments: {
        title: "Product launch",
        slides: [
          { title: "Launch", layout: "cover" },
          { title: "Adoption", layout: "visual-showcase", autoVisual: { kind: "bar-chart" } },
        ],
      },
    });
    const { id, filePath, previewFilePath } = deck.structuredContent.presentation;
    expect(deck.structuredContent.presentation.slideCount).toBe(2);
    expect(filePath).toBe(path.join(outputRoot, "decks", `${id}.pptx`));
    expect(previewFilePath).toBe(path.join(outputRoot, "decks", `${id}-preview.html`));
    expect(deck.content[0].text).toContain(filePath);
    expect(deck.content[0].text).toContain(previewFilePath);
    const [pptx, html] = await Promise.all([readFile(filePath), readFile(previewFilePath, "utf8")]);
    expect(pptx.subarray(0, 4)).toEqual(Buffer.from("504b0304", "hex"));
    expect(html).toContain("Slide Studio");
    expect(html).toContain('"visualSvgUrl":"data:image/svg+xml;charset=utf-8,%3Csvg');

    const status = await rpc("tools/call", {
      name: "get_presentation_status", arguments: { presentationId: id },
    });
    expect(status.structuredContent.presentation.filePath).toBe(filePath);

    const generated = await rpc("tools/call", {
      name: "generate_slide_visual", arguments: { kind: "bar-chart", title: "Adoption" },
    });
    const { pngPath, svgPath, pngFilename, svgFilename } = generated.structuredContent.visual;
    expect(pngPath).toBe(path.join(outputRoot, "visuals", pngFilename));
    expect(svgPath).toBe(path.join(outputRoot, "visuals", svgFilename));
    expect(generated.content[0].text).toContain(pngPath);
    expect(generated.content[0].text).toContain(svgPath);

    child.stdin.end();
    expect(await responses.next()).toMatchObject({ done: true });
    expect(await exit, stderr).toBe(0);
  } finally {
    if (!child.stdin.writableEnded) child.stdin.end();
    try {
      await exit;
    } finally {
      clearTimeout(deadline);
      lines.close();
    }
  }
}, 20_000);
