import { createApp } from "./http/app.js";

const port = Number(process.env.PORT ?? 3333);
const server = createApp().listen(port, () => {
  const address = server.address();
  const localPort = typeof address === "object" && address ? address.port : port;
  const base = (process.env.PUBLIC_BASE_URL || `http://localhost:${localPort}`).replace(/\/+$/, "");
  console.log(`SlideCraft Studio: ${base}/`);
  console.log(`MCP: ${base}/mcp`);
  console.log(`OpenAPI: ${base}/openapi.json`);
  console.log(`Health: ${base}/health`);
});
