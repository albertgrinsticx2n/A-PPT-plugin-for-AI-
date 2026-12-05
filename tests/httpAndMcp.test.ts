import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, expect, it, vi } from "vitest";
import { createApp } from "../src/http/app.js";
import { PptxService } from "../src/services/pptxService.js";
import { TemplateService } from "../src/services/templateService.js";
import { VisualService } from "../src/services/visualService.js";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "slidecraft-http-"));
const templateService = new TemplateService();
const visualService = new VisualService({ templateService, outputDir: path.join(tempDir, "visuals") });
const pptxService = new PptxService({ templateService, visualService, outputDir: path.join(tempDir, "decks") });
const publicBaseUrl = "http://localhost:3333";
const appServices = { templateService, visualService, pptxService };
const api = request(createApp({ ...appServices, publicBaseUrl, apiKey: "" }));
const query = "\u79d1\u6280 \u53d1\u5e03\u4f1a";
const widgetUri = "ui://widget/slide-studio.html";
const pptxType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

afterAll(() => rm(tempDir, { recursive: true, force: true }));

it("uses the forwarded HTTPS protocol for OpenAPI discovery", async () => {
  vi.stubEnv("PUBLIC_BASE_URL", undefined);
  try {
    const { body } = await request(createApp(appServices)).get("/openapi.json")
      .set("Host", "slidecraft.onrender.com")
      .set("X-Forwarded-Proto", "https")
      .expect(200);
    expect(body.servers[0].url).toBe("https://slidecraft.onrender.com");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("requires a valid Bearer token for API and MCP requests while keeping health public", async () => {
  const protectedApi = request(createApp({ ...appServices, apiKey: "secret-token" }));
  await protectedApi.get("/health").expect(200);

  const search = () => protectedApi.post("/api/templates/search").send({ query });
  const mcp = () => protectedApi.post("/mcp")
    .set("Accept", "application/json, text/event-stream")
    .send({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: {
        protocolVersion: "2025-03-26", capabilities: {},
        clientInfo: { name: "integration-test", version: "1.0.0" },
      },
    });

  for (const makeRequest of [search, mcp]) {
    await makeRequest().expect(401, { error: "unauthorized" });
    await makeRequest().set("Authorization", "Bearer invalid-token").expect(401, { error: "unauthorized" });
  }
  const auth = "Bearer secret-token";
  const { body: searchBody } = await search().set("Authorization", auth).expect(200);
  expect(searchBody).toMatchObject({ mode: "templates", query });
  const { body: mcpBody } = await mcp().set("Authorization", auth).expect(200);
  expect(mcpBody.result.serverInfo.name).toBe("slidecraft-chatgpt-plugin");
});

it("serves health, discovery, the OpenAPI operations, and the Studio", async () => {
  await api.get("/health").expect(200, {
    status: "ok",
    service: "slidecraft-chatgpt-plugin",
    protocols: ["chatgpt-apps-mcp", "custom-gpt-openapi-3.1"],
  });
  const { body } = await api.get("/openapi.json").expect(200);
  expect(body.openapi).toBe("3.1.0");
  expect(body.servers).toEqual([{ url: publicBaseUrl }]);
  expect(body.paths).toMatchObject({
    "/api/templates/search": { post: { operationId: "searchTemplates" } },
    "/api/templates/{templateId}": { get: { operationId: "getTemplateDetail" } },
    "/api/visuals/generate": { post: { operationId: "generateSlideVisual" } },
    "/api/presentations": { post: { operationId: "createPresentation" } },
    "/api/presentations/{presentationId}": { get: { operationId: "getPresentationStatus" } },
  });
  for (const endpoint of ["/api/visuals/generate", "/api/presentations"]) {
    expect(body.paths[endpoint].post.responses).toHaveProperty("201");
  }
  const discovery = await api.get("/.well-known/ai-plugin.json").expect(200);
  expect(discovery.body).toMatchObject({
    api: { url: `${publicBaseUrl}/openapi.json` },
    mcp: { url: `${publicBaseUrl}/mcp` },
  });
  const studio = await api.get("/").expect(200).expect("Content-Type", /text\/html/);
  expect(studio.text).toContain('"mode":"templates"');
  expect(studio.text).toContain(templateService.listTemplates()[0].id);
});

it("searches templates, generates visuals, and creates a downloadable deck with a live preview", async () => {
  const search = await api.post("/api/templates/search").send({ query }).expect(200);
  expect(search.body).toMatchObject({ mode: "templates", query, sourcesUsed: ["curated"] });
  expect(search.body.total).toBeGreaterThan(0);
  const [template] = search.body.templates;
  const detail = await api.get(`/api/templates/${template.id}`).expect(200);
  expect(detail.body).toMatchObject({ mode: "templates", template: { id: template.id } });

  const { body } = await api.post("/api/visuals/generate")
    .send({ kind: "bar-chart", title: "Quarterly adoption", templateId: template.id }).expect(201);
  expect(body.mode).toBe("visual");
  const { visual } = body;
  await api.get(new URL(visual.svgUrl).pathname).expect(200)
    .expect("Content-Type", "image/svg+xml; charset=utf-8")
    .expect("X-Content-Type-Options", "nosniff")
    .expect("Content-Security-Policy", "sandbox");
  const png = await api.get(new URL(visual.pngUrl).pathname).expect(200).expect("Content-Type", "image/png");
  expect(png.body.subarray(0, 8)).toEqual(Buffer.from("89504e470d0a1a0a", "hex"));

  const title = "Product launch review";
  const deck = await api.post("/api/presentations").send({
    title,
    templateId: template.id,
    slides: [
      { title: "Adoption", layout: "content", visualId: visual.id },
      { title: "Rollout", layout: "visual-showcase", autoVisual: { kind: "process-flow" } },
    ],
  }).expect(201);
  expect(deck.body.mode).toBe("presentation");
  const { presentation } = deck.body;
  expect(presentation.slides).toMatchObject([
    { visualId: visual.id, visualPngUrl: visual.pngUrl },
    { visualKind: "process-flow", visualPngUrl: expect.stringMatching(/\.png$/) },
  ]);
  await api.get(`/api/presentations/${presentation.id}`).expect(200, deck.body);
  const pptx = await api.get(new URL(presentation.downloadUrl).pathname)
    .buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => callback(null, Buffer.concat(chunks)));
      res.on("error", callback);
    })
    .expect(200).expect("Content-Type", pptxType)
    .expect("Content-Disposition", `attachment; filename="${presentation.filename}"`);
  expect(pptx.body.subarray(0, 4)).toEqual(Buffer.from("504b0304", "hex"));
  const preview = await api.get(new URL(presentation.previewUrl).pathname)
    .expect(200).expect("Content-Type", "text/html; charset=utf-8");
  expect(preview.text).toContain("Slide Studio");
  expect(preview.text).toContain(`"title":"${title}"`);
});

it("returns validation errors and rejects invalid or missing artifact paths", async () => {
  const invalid = await api.post("/api/visuals/generate").send({ kind: "unsupported" }).expect(400);
  expect(invalid.body).toMatchObject({
    error: "validation_error",
    details: expect.arrayContaining([expect.objectContaining({ path: ["kind"] })]),
  });
  for (const endpoint of ["/visuals/..%2Fsecret.png", "/downloads/..%2Fx.pptx"]) {
    const response = await api.get(endpoint);
    expect([400, 404]).toContain(response.status);
  }
  await api.get("/visuals/missing.png").expect(404, { error: "artifact_not_found" });
  await api.get("/downloads/missing.pptx").expect(404, { error: "artifact_not_found" });
  await api.get("/api/templates/missing").expect(404);
  await api.get("/api/presentations/missing").expect(404);
  await api.get("/preview/missing").expect(404);
});

it("serves the SlideCraft tools and widget over stateless MCP Streamable HTTP", async () => {
  let requestId = 0;
  async function rpc(method: string, params?: Record<string, unknown>) {
    const id = ++requestId;
    const { body } = await api.post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .send({ jsonrpc: "2.0", id, method, params })
      .expect(200).expect("Content-Type", /application\/json/);
    expect(body).toMatchObject({ jsonrpc: "2.0", id });
    expect(body.error).toBeUndefined();
    return body.result;
  }

  const initialized = await rpc("initialize", {
    protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "integration-test", version: "1.0.0" },
  });
  expect(initialized.serverInfo).toMatchObject({ name: "slidecraft-chatgpt-plugin", version: "1.0.0" });

  const { tools } = await rpc("tools/list");
  expect(tools).toHaveLength(5);
  for (const name of [
    "search_templates", "get_template_detail", "generate_slide_visual", "create_presentation", "get_presentation_status",
  ]) {
    expect(tools).toContainEqual(expect.objectContaining({
      name, _meta: expect.objectContaining({ "openai/outputTemplate": widgetUri }),
    }));
  }

  const { resources } = await rpc("resources/list");
  expect(resources).toContainEqual(expect.objectContaining({ uri: widgetUri }));
  const { contents } = await rpc("resources/read", { uri: widgetUri });
  expect(contents).toContainEqual(expect.objectContaining({
    uri: widgetUri, mimeType: "text/html+skybridge", text: expect.stringContaining("window.openai"),
  }));

  const templates = await rpc("tools/call", { name: "search_templates", arguments: { query } });
  expect(templates.structuredContent).toMatchObject({ mode: "templates", query });
  expect(templates.structuredContent.templates.length).toBeGreaterThan(0);
  const deck = await rpc("tools/call", {
    name: "create_presentation",
    arguments: { title: "MCP launch deck", slides: [{ title: "Launch", layout: "cover" }] },
  });
  expect(deck.structuredContent).toMatchObject({ mode: "presentation", presentation: { title: "MCP launch deck" } });
  const { downloadUrl, filename } = deck.structuredContent.presentation;
  expect(filename).toMatch(/\.pptx$/);
  expect(downloadUrl).toBe(`${publicBaseUrl}/downloads/${filename}`);
  await api.get(new URL(downloadUrl).pathname).expect(200).expect("Content-Type", pptxType);
});
