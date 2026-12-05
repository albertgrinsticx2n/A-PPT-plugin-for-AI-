export const SLIDE_STUDIO_RESOURCE_URI = "ui://widget/slide-studio.html";
export const SLIDE_STUDIO_MIME_TYPE = "text/html+skybridge";

export function renderSlideStudioHtml(initialPayload?: Record<string, unknown>): string {
  const initialJson = JSON.stringify(initialPayload ?? null)
    .replace(/[<>&]/g, character => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));

  return String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Slide Studio</title>
<style>
:root{color-scheme:light dark;--bg:#f3f5f9;--panel:#fff;--ink:#182238;--muted:#526078;--line:#d8deea;--brand:#4146bf;--on-brand:#fff}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#141824;--panel:#1e2434;--ink:#edf1fb;--muted:#b0bad0;--line:#343e55;--brand:#a8acff;--on-brand:#161937}}
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark;--bg:#141824;--panel:#1e2434;--ink:#edf1fb;--muted:#b0bad0;--line:#343e55;--brand:#a8acff;--on-brand:#161937}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
.shell{max-width:1280px;margin:auto;padding:clamp(14px,3vw,36px)}
.bar,.row,.actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.bar{justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:20px}
.brand{font-size:18px;font-weight:750;letter-spacing:-.025em}
h1,h2,p{margin:0}
h1{font-size:clamp(22px,4vw,36px);letter-spacing:-.035em;line-height:1.15}
h2{font-size:17px;line-height:1.3}
.muted,.status{color:var(--muted)}
.status:not(:empty){margin-top:12px}
.heading{margin-bottom:16px}
button,.action{font:inherit;font-size:13px;font-weight:650;border:1px solid var(--line);border-radius:8px;padding:7px 11px;color:var(--ink);background:var(--panel);text-decoration:none;cursor:pointer}
.primary{background:var(--brand);color:var(--on-brand);border-color:transparent}
button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:2px solid var(--brand);outline-offset:3px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px}
.card,.canvas,.notes,.welcome{background:var(--panel);border:1px solid var(--line);border-radius:12px}
.card{overflow:hidden;display:flex;flex-direction:column}
.card-body,.welcome,.notes{padding:14px}
.card-body{display:grid;gap:10px;justify-items:start}
.card img,.placeholder{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--bg)}
.badge{border:1px solid var(--line);border-radius:999px;padding:2px 8px;color:var(--muted);font-size:12px}
.swatches{gap:5px}
.swatch{display:block;width:17px;height:17px;border-radius:50%;border:1px solid var(--line)}
.canvas{display:grid;place-items:center;min-height:120px;padding:clamp(8px,2vw,18px);margin:14px 0}
.canvas img{display:block;width:auto;max-width:100%;max-height:68vh;object-fit:contain}
.deck{display:grid;grid-template-columns:150px minmax(0,1fr);gap:14px}
.filmstrip{display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:70vh;padding:4px}
.thumb{flex:none;text-align:left;padding:0;overflow:hidden}
.thumb[aria-current=true]{outline:2px solid var(--brand);outline-offset:1px}
.thumb-label{display:block;padding:3px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.slide{aspect-ratio:16/9;container-type:inline-size;overflow:hidden;background:var(--slide-background);color:var(--slide-text);border-radius:8px;border:1px solid var(--line)}
.slide-content{height:100%;display:flex;flex-direction:column;gap:2cqw;padding:5cqw;border-top:1cqw solid var(--slide-primary)}
.slide-content.cover,.slide-content.closing{justify-content:center}
.slide-title{font-size:5cqw;line-height:1.1;letter-spacing:-.025em;color:var(--slide-primary)}
.cover .slide-title,.closing .slide-title{font-size:7cqw}
.slide-subtitle{color:var(--slide-mutedText);font-size:2.5cqw}
.slide-body{display:flex;gap:3cqw;flex:1;min-height:0;font-size:2.5cqw;line-height:1.35}
.slide-copy,.slide-visual{flex:1;min-width:0}
.slide-visual{min-height:0;width:0;object-fit:contain}
.slide ul{margin:0;padding-left:3cqw}
.slide li+li{margin-top:1cqw}
.columns,.metrics{display:flex;gap:1.5cqw}
.columns>div,.metrics>div{flex:1;min-width:0;background:var(--slide-surface);padding:1.5cqw;border-top:.45cqw solid var(--slide-secondary)}
.metrics strong{display:block;color:var(--slide-accent);font-size:3.7cqw}
.controls{justify-content:space-between;margin:12px 0}
.notes summary{cursor:pointer;font-weight:650}
.notes p{white-space:pre-wrap;margin-top:8px}
@media(max-width:650px){.deck{grid-template-columns:minmax(0,1fr)}.filmstrip{grid-row:2;flex-direction:row;max-height:none}.thumb{width:116px}}
</style>
</head>
<body>
<div class="shell">
  <header class="bar"><span class="brand">Slide Studio</span><div id="host-actions" class="actions"></div></header>
  <main id="studio"></main>
  <p id="status" class="status" role="status"></p>
</div>
<script>
window.__SLIDECRAFT_INITIAL_DATA__ = ${initialJson};
(() => {
  const studio = document.getElementById("studio");
  const actions = document.getElementById("host-actions");
  const status = document.getElementById("status");
  const paletteKeys = ["background", "surface", "primary", "secondary", "accent", "text", "mutedText"];
  const defaults = ["#f4f6fb", "#ffffff", "#303885", "#5364ae", "#7242b2", "#182238", "#536079"];
  const svgPrefix = "data:image/svg+xml;charset=utf-8,";
  const list = value => Array.isArray(value) ? value : [];
  let payload = window.openai?.toolOutput ?? window.__SLIDECRAFT_INITIAL_DATA__;
  let index = 0;
  let navigate;

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof value === "string" || typeof value === "number") node.textContent = value;
    return node;
  }

  function button(label, handler, primary = false) {
    const node = el("button", primary ? "primary" : "", label);
    node.type = "button";
    node.addEventListener("click", handler);
    return node;
  }

  function color(value) {
    return typeof value === "string" && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : undefined;
  }

  function networkUrl(value) {
    if (typeof value !== "string" || !value.trim()) return;
    try {
      const url = new URL(value, document.baseURI);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch {}
  }

  function imageUrl(value) {
    if (typeof value === "string" && /^data:image\/(?:svg\+xml|png)(?:;charset=utf-8)?(?:;base64)?,/i.test(value)) return value;
    return networkUrl(value);
  }

  function inlineSvg(value) {
    if (typeof value === "string" && /^\s*<svg[\s>]/i.test(value)) {
      return svgPrefix + encodeURIComponent(value.toWellFormed?.() ?? value.replace(/[\uD800-\uDFFF]/g, "\uFFFD"));
    }
  }

  function picture(src, alt, className) {
    const node = el("img", className);
    node.alt = typeof alt === "string" ? alt : "";
    node.src = src;
    return node;
  }

  function download(parent, label, href, filename, primary) {
    if (!href) return;
    const node = el("a", primary ? "action primary" : "action", label);
    node.href = href;
    node.download = typeof filename === "string" ? filename : "";
    parent.append(node);
  }

  function swatches(palette) {
    const row = el("div", "row swatches");
    for (const key of paletteKeys) {
      const value = color(palette?.[key]);
      if (!value) continue;
      const swatch = el("span", "swatch");
      swatch.style.backgroundColor = value;
      swatch.setAttribute("role", "img");
      swatch.setAttribute("aria-label", key + " " + value);
      swatch.title = key + " " + value;
      row.append(swatch);
    }
    return row;
  }

  function badges(...values) {
    const row = el("div", "row");
    for (const value of values) {
      if (typeof value === "string" && value) row.append(el("span", "badge", value));
    }
    return row;
  }

  async function hostAction(action) {
    status.textContent = "";
    try { await action(); }
    catch { status.textContent = "The action could not be completed. Try again."; }
  }

  function followUp(label, prompt, primary) {
    return button(label, () => hostAction(() => window.openai.sendFollowUpMessage({ prompt })), primary);
  }

  function renderTemplates(data) {
    const grid = el("div", "grid");
    for (const template of list(data.templates ?? (data.template ? [data.template] : []))) {
      if (!template || typeof template !== "object") continue;
      const card = el("article", "card");
      const src = inlineSvg(template.previewSvg) ?? imageUrl(template.previewSvg);
      card.append(src ? picture(src, "") : el("div", "placeholder"));
      const body = el("div", "card-body");
      const title = el("div");
      title.append(el("h2", "", template.name), el("p", "muted", template.nameZh));
      body.append(title, badges(template.category, template.tone), swatches(template.palette));
      if (typeof template.id === "string" && template.id) {
        body.append(window.openai?.sendFollowUpMessage
          ? followUp("Use Template", "Use the SlideCraft template with ID " + JSON.stringify(template.id) + ".", true)
          : button("Copy Template ID", async () => {
              try {
                await navigator.clipboard.writeText(template.id);
                status.textContent = "Copied template ID " + template.id + ".";
              } catch {
                status.textContent = "Template ID " + template.id;
              }
            }, true));
      }
      card.append(body);
      grid.append(card);
    }
    studio.append(el("h1", "heading", "Templates"), grid);
    if (!grid.childElementCount) studio.append(el("p", "muted", "No templates found."));
  }

  function renderVisual(data) {
    const visual = data.visual ?? data;
    const svg = imageUrl(visual.svgUrl) ?? inlineSvg(visual.svg ?? visual.previewSvg)
      ?? imageUrl(visual.svg ?? visual.previewSvg);
    const png = imageUrl(visual.pngUrl);
    const dimensions = Number.isFinite(visual.width) && Number.isFinite(visual.height)
      ? visual.width + " × " + visual.height + " px" : "";
    const canvas = el("div", "canvas");
    const links = el("div", "actions");
    canvas.append(svg || png ? picture(svg ?? png, visual.title ?? "Generated slide visual")
      : el("p", "muted", "Visual preview unavailable."));
    download(links, "Download SVG", svg, visual.svgFilename ?? "visual.svg");
    download(links, "Download PNG", png, visual.pngFilename ?? "visual.png");
    if (window.openai?.sendFollowUpMessage) {
      links.append(followUp("Generate Slide Visual", "Generate another slide visual based on " + JSON.stringify(visual.title ?? "")));
    }
    studio.append(el("h1", "heading", visual.title ?? "Slide visual"),
      badges(visual.kind, dimensions, visual.provider), canvas, swatches(visual.palette ?? data.palette), links);
  }

  function bulletList(items) {
    const node = el("ul");
    for (const item of list(items)) node.append(el("li", "", item));
    return node;
  }

  function slideCard(slide, palette, thumbnail = false) {
    const frame = el("div", "slide");
    paletteKeys.forEach((key, i) => frame.style.setProperty("--slide-" + key, color(palette?.[key]) ?? defaults[i]));
    const content = el("div", "slide-content");
    if (slide.layout === "cover" || slide.layout === "closing") content.classList.add(slide.layout);
    content.append(el(thumbnail ? "div" : "h2", "slide-title", slide.title ?? "Untitled slide"));
    if (slide.subtitle) content.append(el("p", "slide-subtitle", slide.subtitle));
    const body = el("div", "slide-body");
    const copy = el("div", "slide-copy");
    if (list(slide.bullets).length) copy.append(bulletList(slide.bullets));
    if (slide.leftColumn || slide.rightColumn) {
      const columns = el("div", "columns");
      for (const column of [slide.leftColumn, slide.rightColumn]) {
        if (!column) continue;
        const block = el("div");
        if (column.heading) block.append(el("strong", "", column.heading));
        block.append(bulletList(column.items));
        columns.append(block);
      }
      copy.append(columns);
    }
    if (list(slide.metrics).length) {
      const metrics = el("div", "metrics");
      for (const metric of slide.metrics) {
        if (!metric) continue;
        const block = el("div");
        block.append(el("strong", "", metric.value), el("p", "", metric.label), el("p", "", metric.delta));
        metrics.append(block);
      }
      copy.append(metrics);
    }
    if (copy.childElementCount) body.append(copy);
    const src = imageUrl(slide.visualPngUrl) ?? imageUrl(slide.visualSvgUrl);
    if (src) body.append(picture(src, thumbnail ? "" : "Slide visual", "slide-visual"));
    if (body.childElementCount) content.append(body);
    frame.append(content);
    return frame;
  }

  function renderPresentation(data) {
    const deck = data.presentation ?? data.deck ?? data;
    const slides = list(deck.slides).filter(slide => slide && typeof slide === "object");
    const palette = deck.palette ?? data.palette;
    const heading = el("div", "bar");
    const title = el("div");
    title.append(el("h1", "", deck.title ?? "Presentation"));
    if (deck.subtitle) title.append(el("p", "muted", deck.subtitle));
    const links = el("div", "actions");
    const href = networkUrl(deck.downloadUrl) ?? networkUrl(data.downloadUrl);
    download(links, "Download .pptx", href, deck.filename, true);
    if (!href && window.openai?.sendFollowUpMessage) {
      links.append(followUp("Export PPTX", "Export the SlideCraft presentation " + JSON.stringify(deck.id ?? deck.title ?? "") + " as PPTX.", true));
    }
    heading.append(title, links);
    studio.append(heading);
    if (!slides.length) {
      studio.append(el("p", "muted", "This presentation has no slides."));
      return;
    }

    const workspace = el("div", "deck");
    const strip = el("nav", "filmstrip");
    strip.setAttribute("aria-label", "Slide thumbnails");
    const viewer = el("section");
    viewer.setAttribute("aria-label", "Slide preview");
    const stage = el("div");
    const controls = el("div", "row controls");
    const prev = button("Previous", () => navigate(index - 1, prev));
    const next = button("Next", () => navigate(index + 1, next));
    const counter = el("span", "muted");
    counter.setAttribute("aria-live", "polite");
    const layout = el("span", "badge");
    const notes = el("details", "notes");
    const notesText = el("p");
    controls.append(prev, counter, layout, next);
    notes.append(el("summary", "", "Speaker notes"), notesText);
    viewer.append(stage, controls, notes);
    const thumbs = slides.map((slide, i) => {
      const thumb = button("", () => navigate(i));
      thumb.className = "thumb";
      const preview = slideCard(slide, palette, true);
      preview.setAttribute("aria-hidden", "true");
      thumb.append(preview, el("span", "thumb-label", (i + 1) + ". " + (slide.title ?? "Untitled slide")));
      strip.append(thumb);
      return thumb;
    });
    workspace.append(strip, viewer);
    studio.append(workspace);
    navigate = (target, trigger) => {
      index = Math.max(0, Math.min(target, slides.length - 1));
      const slide = slides[index];
      stage.replaceChildren(slideCard(slide, palette));
      counter.textContent = (index + 1) + " / " + slides.length;
      layout.textContent = typeof slide.layout === "string" ? slide.layout : "content";
      notesText.textContent = typeof slide.speakerNotes === "string" && slide.speakerNotes
        ? slide.speakerNotes : "No speaker notes for this slide.";
      prev.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      thumbs.forEach((thumb, i) => thumb.setAttribute("aria-current", String(i === index)));
      if (trigger?.disabled) (trigger === prev && !next.disabled ? next : trigger === next && !prev.disabled ? prev : thumbs[index]).focus();
      thumbs[index].scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    navigate(index);
  }

  function render(theme) {
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
    actions.replaceChildren();
    studio.replaceChildren();
    status.textContent = "";
    navigate = undefined;
    if (window.openai?.requestDisplayMode) {
      actions.append(button("Fullscreen", () => hostAction(() => window.openai.requestDisplayMode({ mode: "fullscreen" }))));
    }
    switch (payload?.mode) {
      case "templates": renderTemplates(payload); break;
      case "visual": renderVisual(payload); break;
      case "presentation": renderPresentation(payload); break;
      default: {
        const welcome = el("section", "welcome");
        welcome.append(el("h1", "heading", "Welcome to Slide Studio"),
          el("p", "muted", "Search for a template, generate a slide visual, or create a presentation to preview it here."));
        if (window.openai?.sendFollowUpMessage) {
          welcome.append(followUp("Generate Slide Visual", "Help me generate a slide visual."));
        }
        studio.append(welcome);
      }
    }
  }

  window.addEventListener("openai:set_globals", event => {
    const globals = event.detail?.globals;
    if (globals && Object.hasOwn(globals, "toolOutput")) {
      payload = globals.toolOutput;
      index = 0;
      render(globals.theme ?? window.openai?.theme);
    } else if (globals?.theme === "light" || globals?.theme === "dark") {
      document.documentElement.dataset.theme = globals.theme;
    }
  });
  window.addEventListener("keydown", event => {
    if (!navigate || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      navigate(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });
  render(window.openai?.theme);
})();
</script>
</body>
</html>`;
}
