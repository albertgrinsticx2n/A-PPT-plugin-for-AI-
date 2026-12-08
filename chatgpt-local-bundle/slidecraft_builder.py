"""Search the SlideCraft catalog and build themed PowerPoint decks offline."""

import argparse
import json
import re
import unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory, mkstemp
from textwrap import fill
import os


_HAN = r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af]"
_WORDS = re.compile(rf"{_HAN}+|(?:(?!{_HAN})[^\W_])+", re.UNICODE)
_SEARCH_FIELDS = (
    (("name", "nameZh"), 8), (("tags",), 6), (("category",), 4),
    (("tone",), 4), (("description", "descriptionZh"), 2), (("sampleOutline",), 3),
)


def load_templates(templates_path=None):
    """Load the UTF-8 catalog, checking the working directory, mount and module."""
    candidates = [Path(templates_path)] if templates_path is not None else [
        Path.cwd() / "templates.json", Path("/mnt/data/templates.json"),
        Path(__file__).resolve().with_name("templates.json"),
    ]
    for path in candidates:
        if path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    raise FileNotFoundError("templates.json not found. Checked: " + ", ".join(map(str, candidates)))


def _normalize(value):
    return unicodedata.normalize("NFKC", value).strip().casefold()


def _match_strength(value, token, bigrams):
    if value == token or token in _WORDS.findall(value):
        return 1
    if re.fullmatch(_HAN + "+", token) and token in value:
        return 0.75
    return 0.5 * sum(pair in value for pair in bigrams) / len(bigrams) if bigrams else 0


def _rank(template, tokens):
    fields = []
    for keys, weight in _SEARCH_FIELDS:
        values = []
        for key in keys:
            value = template[key]
            values.extend([value] if isinstance(value, str) else value)
        fields.append(([_normalize(value) for value in values], weight))

    score = 0
    coverage = 0
    for token in tokens:
        bigrams = set(a + b for a, b in zip(token, token[1:])) if re.fullmatch(_HAN + "+", token) else set()
        strengths = [
            max((_match_strength(value, token, bigrams) for value in values), default=0)
            for values, _ in fields
        ]
        score += sum(strength * weight for strength, (_, weight) in zip(strengths, fields))
        coverage += max(strengths) >= 0.75
    return score + (12 if len(tokens) > 1 and coverage == len(tokens) else 0)


def search_templates(query, category=None, tone=None, limit=5, templates_path=None):
    """Return up to limit catalog records, ranked like the curated TypeScript search."""
    tokens = list(dict.fromkeys(_WORDS.findall(_normalize(query))))
    category, tone = _normalize(category or ""), _normalize(tone or "")
    ranked = sorted(
        ((_rank(template, tokens), template) for template in load_templates(templates_path)
         if (not category or template["category"] == category)
         and (not tone or template["tone"] == tone)),
        key=lambda item: item[0], reverse=True,
    )
    matches = [template for score, template in ranked if score > 0]
    return (matches or [template for _, template in ranked])[:max(0, limit)]


_DEFAULT_LABELS = {
    "bar-chart": ["A", "B", "C", "D"], "line-chart": ["Q1", "Q2", "Q3", "Q4"],
    "donut-chart": ["A", "B", "C"], "kpi-cards": ["Reach", "Revenue", "Retention"],
    "process-flow": ["Discover", "Plan", "Deliver"], "timeline": ["Start", "Pilot", "Launch"],
    "matrix-2x2": ["Explore", "Invest", "Monitor", "Protect"],
    "comparison-visual": ["Option A", "Option B"],
}


def _draw_chart(ax, kind, labels, values, palette):
    positions = list(range(len(labels)))
    primary, accent = palette["primary"], palette["accent"]
    if kind == "bar-chart":
        bars = ax.bar(positions, values, width=0.56, color=primary)
        bars[-1].set_color(accent)
    else:
        ax.plot(positions, values, marker="o", color=primary, linewidth=3, markersize=8)
        ax.scatter(positions[-1:], values[-1:], color=accent, s=100, zorder=3)
    ax.set_xticks(positions, [fill(label, 16) for label in labels])
    ax.tick_params(colors=palette["mutedText"], labelsize=11, length=0, pad=8)
    ax.grid(axis="y", alpha=0.4, color=palette["secondary"])
    ax.set_axisbelow(True)
    ax.margins(y=0.18)
    for spine in ax.spines.values():
        spine.set_visible(False)


def _draw_cards(ax, kind, rows, palette):
    ax.set_axis_off()
    columns = 2 if kind == "matrix-2x2" else min(3, len(rows))
    height = 0.86 / ((len(rows) + columns - 1) // columns)
    width = 1 / columns
    for index, row in enumerate(rows):
        x = (index % columns) * width + 0.018
        y = 0.96 - (index // columns + 1) * height
        ax.fill_between([x, x + width - 0.036], y, y + height - 0.026,
                        color=palette["surface"], transform=ax.transAxes)
        label = fill(str(row["label"]), max(15, 52 // columns))
        detail = row.get("description", "")
        if "value" in row:
            detail = f'{row["value"]}{row.get("unit", "")}' + (f"\n{detail}" if detail else "")
        ax.text(x + 0.025, y + height * 0.74, label, va="top", weight="bold",
                fontsize=14 if len(rows) <= 4 else 11, color=palette["text"], transform=ax.transAxes)
        ax.text(x + 0.025, y + height * 0.48, fill(detail, max(18, 70 // columns)),
                va="top", fontsize=12, color=palette["mutedText"], transform=ax.transAxes)


def render_visual_png(kind, title, palette, data=None, output_path=None):
    """Render a 1920 × 1080 PNG and return its Path.

    Data is a list of records with label and optional value, unit and description.
    Omitted data produces illustrative placeholders.
    """
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure
    from matplotlib.patches import Circle

    if kind != "hero-bg" and kind not in _DEFAULT_LABELS:
        raise ValueError(f"Unknown visual kind: {kind}")
    rows = data or [
        {"label": label, **({"value": value} if kind in
         {"bar-chart", "line-chart", "donut-chart", "kpi-cards"} else {})}
        for label, value in zip(_DEFAULT_LABELS.get(kind, []), (24, 38, 33, 56))
    ]
    background, accent = palette["background"], palette["accent"]
    fig = Figure(figsize=(12, 6.75), dpi=160, facecolor=background)
    FigureCanvasAgg(fig)
    if title:
        fig.text(0.065, 0.9, title, fontsize=23, weight="bold", color=palette["text"])
    ax = fig.add_axes((0.065, 0.13, 0.87, 0.68), facecolor=background)
    labels = [str(row["label"]) for row in rows]
    if kind in {"bar-chart", "line-chart", "donut-chart"}:
        values = [float(row["value"]) for row in rows]
        if kind == "donut-chart":
            if any(value < 0 for value in values) or sum(values) <= 0:
                raise ValueError("Donut charts require nonnegative values and a positive total.")
            wedges, _ = ax.pie(values, colors=[palette[key] for key in
                               ("primary", "accent", "secondary", "mutedText")],
                               wedgeprops={"width": 0.31, "edgecolor": background})
            ax.set_xlim(-1.25, 2.3)
            legend = ax.legend(wedges, labels, loc="center right", frameon=False)
            for label in legend.get_texts():
                label.set_color(palette["text"])
        else:
            _draw_chart(ax, kind, labels, values, palette)
    elif kind in {"timeline", "process-flow"}:
        ax.set_axis_off()
        xs = [(index + 0.5) / len(rows) for index in range(len(rows))]
        ax.plot(xs, [0.55] * len(rows), color=palette["secondary"], linewidth=2,
                transform=ax.transAxes)
        for index, (x, row) in enumerate(zip(xs, rows), 1):
            ax.text(x, 0.55, str(index), va="center", ha="center", weight="bold",
                    color=background, bbox={"boxstyle": "circle,pad=0.45", "fc": accent, "ec": "none"},
                    transform=ax.transAxes)
            ax.text(x, 0.40, fill(str(row["label"]), max(9, 80 // len(rows))),
                    ha="center", va="top", color=palette["text"], fontsize=13, transform=ax.transAxes)
            ax.text(x, 0.26, fill(row.get("description", ""), max(10, 95 // len(rows))),
                    ha="center", va="top", color=palette["mutedText"], transform=ax.transAxes)
    elif kind == "hero-bg":
        ax.set_axis_off()
        ax.set_position((0, 0, 1, 1))
        ax.set(xlim=(0, 16), ylim=(0, 9), aspect="equal")
        for radius, color, alpha in ((5.2, "surface", 1), (4.0, "secondary", 0.65),
                                     (2.9, "primary", 0.8), (1.75, "accent", 0.9)):
            ax.add_patch(Circle((12.5, 4.3), radius, color=palette[color], alpha=alpha))
    else:
        _draw_cards(ax, kind, rows, palette)

    if output_path is None:
        descriptor, filename = mkstemp(prefix="slidecraft-", suffix=".png")
        os.close(descriptor)
        output_path = filename
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, format="png")
    return path


def build_presentation(spec, output_pptx="slidecraft_deck.pptx", templates_path=None):
    """Build a widescreen deck from a SlideCraft spec and return its Path."""
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
    from pptx.util import Inches, Pt
    from PIL import Image

    template_id = spec.get("templateId", "exec-midnight")
    template = next((item for item in load_templates(templates_path) if item["id"] == template_id), None)
    if template is None:
        raise ValueError(f"Unknown templateId: {template_id}")
    palette, fonts = template["palette"], template["typography"]
    deck = Presentation()
    deck.slide_width, deck.slide_height = Inches(13.3333333), Inches(7.5)
    deck.core_properties.title = spec["title"]
    deck.core_properties.subject = spec.get("subtitle", "")
    deck.core_properties.author = spec.get("author", "")
    layouts = {
        "cover", "agenda", "content", "two-column", "big-stat",
        "visual-showcase", "timeline", "comparison", "closing",
    }

    def color(key):
        value = palette[key].lstrip("#")
        if len(value) == 3:
            value = "".join(character * 2 for character in value)
        return RGBColor.from_string(value.upper())

    def add_slide(item, index, visual):
        layout = item.get("layout", "content")
        if layout not in layouts:
            raise ValueError(f"Unknown slide layout: {layout}")
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = color("background")

        def rect(x, y, w, h, key):
            shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, *map(Inches, (x, y, w, h)))
            shape.fill.solid()
            shape.fill.fore_color.rgb = color(key)
            shape.line.fill.background()

        def text(value, x, y, w, h, size=21, key="text", heading=False, center=False):
            frame = slide.shapes.add_textbox(*map(Inches, (x, y, w, h))).text_frame
            frame.margin_left = frame.margin_right = frame.margin_top = frame.margin_bottom = 0
            frame.vertical_anchor = MSO_ANCHOR.TOP
            frame.word_wrap = True
            frame.auto_size = MSO_AUTO_SIZE.TEXT_TO_FIT_SHAPE
            frame.text = str(value)
            for paragraph in frame.paragraphs:
                paragraph.alignment = PP_ALIGN.CENTER if center else PP_ALIGN.LEFT
                paragraph.space_after = Pt(7)
                paragraph.font.name = fonts["titleFont" if heading else "bodyFont"]
                paragraph.font.size = Pt(size)
                paragraph.font.bold = heading
                paragraph.font.color.rgb = color(key)

        def bullets(items, x, y, w, h):
            if items:
                text("\n".join(f"• {value}" for value in items), x, y, w, h)

        def picture(path, x, y, w, h):
            with Image.open(path) as image:
                ratio = image.width / image.height
            pw, ph = min(w, h * ratio), min(h, w / ratio)
            slide.shapes.add_picture(str(path), Inches(x + (w - pw) / 2),
                                     Inches(y + (h - ph) / 2), Inches(pw), Inches(ph))

        x, full_width = 0.7, 11.93
        entries = item.get("bullets") or []
        metrics = item.get("metrics") or []
        columns = [item.get("leftColumn"), item.get("rightColumn")]
        full_visual = layout == "visual-showcase" and not entries
        width = 5.05 if visual and not full_visual else full_width
        bookend = layout in {"cover", "closing"}
        centered = layout == "closing" and not visual
        title = item.get("title", spec["title"])
        subtitle = item.get("subtitle", spec.get("subtitle", "") if layout == "cover" else "")
        rect(x, 0.38, 0.62, 0.06, "accent")
        rect(x, 7, full_width, 0.015, "secondary")
        text(f"{index:02d}", 12.16, 7.13, 0.47, 0.22, 10, "mutedText", center=True)
        if bookend:
            rect(x, 1.30, width, 0.03, "secondary")
            text(title, x, 1.7, width, 1.65, 44, heading=True, center=centered)
            text(subtitle, x, 3.48, width, 0.85, 23, "mutedText", center=centered)
            bullets(entries, x, 4.55, width, 2.15)
        else:
            text(title, x, 0.67, full_width, 0.8, 33, heading=True)
            if subtitle:
                text(subtitle, x, 1.54, full_width, 0.47, 17, "mutedText")

            y, height = 2.15, 4.55
            if layout in {"agenda", "timeline"} and entries:
                row_height = min(0.82, height / len(entries))
                if layout == "timeline" and len(entries) > 1:
                    rect(x + 0.13, y + 0.18, 0.025, row_height * (len(entries) - 1), "secondary")
                for row, entry in enumerate(entries):
                    top = y + row * row_height
                    if layout == "timeline":
                        rect(x + 0.06, top + 0.10, 0.17, 0.17, "accent")
                    else:
                        text(f"{row + 1:02d}", x, top, 0.55, row_height, 17, "primary", heading=True)
                    text(entry, x + 0.62, top, width - 0.62, row_height, 21)
            elif layout in {"two-column", "comparison"}:
                if not any(columns):
                    middle = (len(entries) + 1) // 2
                    columns = [{"items": entries[:middle]}, {"items": entries[middle:]}]
                card_width = (width - 0.24) / 2
                for col, column in enumerate(columns):
                    if column is None:
                        continue
                    left = x + col * (card_width + 0.24)
                    rect(left, y, card_width, height, "surface")
                    rect(left, y, card_width, 0.06, "accent" if col else "primary")
                    header = column.get("heading")
                    if header:
                        text(header, left + 0.22, y + 0.22, card_width - 0.44, 0.65, 21, heading=True)
                    top = 1.0 if header else 0.25
                    bullets(column.get("items", []), left + 0.22, y + top,
                            card_width - 0.44, height - top - 0.18)
            elif layout == "big-stat" and metrics:
                columns_count = min(2 if visual else 3, len(metrics))
                rows_count = (len(metrics) + columns_count - 1) // columns_count
                card_width = width / columns_count
                card_height = (3.2 if entries else height) / rows_count
                for position, metric in enumerate(metrics):
                    left = x + (position % columns_count) * card_width
                    top = y + (position // columns_count) * card_height
                    rect(left, top, card_width - 0.15, card_height - 0.15, "surface")
                    text(metric["value"], left + 0.16, top + 0.12, card_width - 0.45,
                         card_height * 0.37, 42, "primary", heading=True)
                    text(metric["label"], left + 0.16, top + card_height * 0.50,
                         card_width - 0.45, card_height * 0.23, 18)
                    if metric.get("delta"):
                        text(metric["delta"], left + 0.16, top + card_height * 0.73,
                             card_width - 0.45, card_height * 0.16, 13, "mutedText")
                bullets(entries, x, y + 3.22, width, 1.3)
            else:
                bullets(entries, x, y, width, height)

        if visual:
            if full_visual:
                picture(visual, x, 2.01 if subtitle else 1.67, full_width, 4.74 if subtitle else 5.08)
            else:
                picture(visual, 6.15, 1.43 if bookend else 2.15, 6.48, 5.32 if bookend else 4.55)
        if item.get("speakerNotes"):
            slide.notes_slide.notes_text_frame.text = item["speakerNotes"]

    with TemporaryDirectory(prefix="slidecraft-") as scratch:
        for index, item in enumerate(spec["slides"], 1):
            visual = item.get("visualPath")
            auto = item.get("autoVisual")
            if not visual and auto:
                visual = render_visual_png(auto["kind"], auto.get("title", item.get("title", spec["title"])),
                                           palette, auto.get("data"), Path(scratch) / f"{index}.png")
            add_slide(item, index, visual)
        output = Path(output_pptx)
        output.parent.mkdir(parents=True, exist_ok=True)
        deck.save(str(output))
    return output


def _main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--search", metavar="QUERY", help="Search the template catalog")
    mode.add_argument("--build", metavar="SPEC_JSON", type=Path, help="Build a deck from a JSON spec")
    parser.add_argument("--out", default="slidecraft_deck.pptx", help="Output path for --build")
    args = parser.parse_args()
    if args.search is not None:
        print(json.dumps(search_templates(args.search), indent=2))
    else:
        spec = json.loads(args.build.read_text(encoding="utf-8-sig"))
        print(build_presentation(spec, args.out))


if __name__ == "__main__":
    _main()
