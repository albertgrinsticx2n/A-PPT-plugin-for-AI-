import { createApp } from "./http/app.js";

const port = Number(process.env.PORT ?? 3333);
const host = process.env.HOST || "0.0.0.0";
const server = createApp().listen(port, host, () => {
  const address = server.address();
  const localPort = typeof address === "object" && address ? address.port : port;
  console.log(`SlideCraft listening on ${host} port ${localPort}`);
  const base = (process.env.PUBLIC_BASE_URL || `http://localhost:${localPort}`).replace(/\/+$/, "");
  console.log(`SlideCraft Studio: ${base}/`);
  console.log(`MCP: ${base}/mcp`);
  console.log(`OpenAPI: ${base}/openapi.json`);
  console.log(`Health: ${base}/health`);
});

function shutdown(signal: NodeJS.Signals) {
  console.log(`Received ${signal}, closing the SlideCraft server`);
  server.close(error => {
    if (error) {
      console.error("Failed to close the SlideCraft server", error);
      process.exitCode = 1;
    }
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
