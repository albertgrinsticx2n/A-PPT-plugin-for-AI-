import { mkdir, writeFile } from "node:fs/promises";
import { curatedTemplates } from "../src/data/templates.js";

const bundle = new URL("../chatgpt-local-bundle/", import.meta.url);
const templates = curatedTemplates.map(({
  id, name, nameZh, category, tone, aspectRatio, description, descriptionZh,
  tags, palette, typography, recommendedLayouts, sampleOutline,
}) => ({
  id, name, nameZh, category, tone, aspectRatio, description, descriptionZh,
  tags, palette, typography, recommendedLayouts, sampleOutline,
}));

await mkdir(bundle, { recursive: true });
await writeFile(new URL("templates.json", bundle), JSON.stringify(templates, null, 2) + "\n");
