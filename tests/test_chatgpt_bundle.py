import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUNDLE_DIR = ROOT / "chatgpt-local-bundle"
sys.path.insert(0, str(BUNDLE_DIR))

import slidecraft_builder  # noqa: E402


class ChatGptLocalBundleTests(unittest.TestCase):
    def test_templates_json_integrity(self):
        templates_path = BUNDLE_DIR / "templates.json"
        self.assertTrue(templates_path.is_file(), "templates.json must exist")
        data = json.loads(templates_path.read_text(encoding="utf-8"))
        self.assertEqual(len(data), 10)
        for item in data:
            for key in ("id", "name", "nameZh", "category", "tone", "palette", "typography", "tags"):
                self.assertIn(key, item)
            self.assertNotIn("previewSvg", item)

    def test_bilingual_template_search_ranking(self):
        cases = [
            ("科技 发布会", "silicon-keynote"),
            ("融资 BP", "startup-pitch"),
            ("学术答辩", "academic-slate"),
            ("data report", "data-pulse"),
            ("minimal pitch", "nordic-minimal"),
            ("新中式 水墨", "guochao-ink"),
        ]
        templates_path = BUNDLE_DIR / "templates.json"
        for query, expected_id in cases:
            with self.subTest(query=query):
                results = slidecraft_builder.search_templates(query, limit=3, templates_path=templates_path)
                self.assertGreater(len(results), 0)
                self.assertEqual(results[0]["id"], expected_id)

    def test_category_and_tone_filters(self):
        templates_path = BUNDLE_DIR / "templates.json"
        results = slidecraft_builder.search_templates("", category="tech", tone="bold", templates_path=templates_path)
        self.assertEqual([t["id"] for t in results], ["cyber-neon"])


if __name__ == "__main__":
    unittest.main()
