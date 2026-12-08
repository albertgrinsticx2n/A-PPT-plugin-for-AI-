#!/usr/bin/env node
import os from "node:os";
import path from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { PptxService } from "../services/pptxService.js";
import { TemplateService } from "../services/templateService.js";
import { VisualService } from "../services/visualService.js";
import { createSlideCraftMcpServer } from "./server.js";

const outputRoot = process.env.SLIDECRAFT_OUTPUT_DIR || path.join(os.homedir(), "SlideCraft-Output");
const templateService = new TemplateService();
const visualService = new VisualService({ outputDir: path.join(outputRoot, "visuals"), templateService });
const pptxService = new PptxService({ outputDir: path.join(outputRoot, "decks"), templateService, visualService });

const server = createSlideCraftMcpServer({ mode: "local", templateService, visualService, pptxService });
try {
  await server.connect(new StdioServerTransport());
} catch (error) {
  console.error("Failed to start the SlideCraft MCP server", error);
  process.exitCode = 1;
}
