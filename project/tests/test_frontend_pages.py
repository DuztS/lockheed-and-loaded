"""Frontend page delivery checks; these do not claim to test Kailah's API."""
import unittest
from html.parser import HTMLParser

from app import app


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


class FrontendPagesTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_pages_render_and_accessibility_references_resolve(self):
        for path in ("/", "/scenario", "/feedback", "/completion"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                html = response.get_data(as_text=True)
                self.assertNotIn("{{", html)
                parser = PageParser()
                parser.feed(html)
                ids = [attrs["id"] for _, attrs in parser.tags if "id" in attrs]
                self.assertEqual(len(ids), len(set(ids)))
                for tag, attrs in parser.tags:
                    for key in ("for", "aria-labelledby", "aria-describedby", "aria-controls"):
                        for target in attrs.get(key, "").split():
                            self.assertIn(target, ids)
                    self.assertFalse(any(key.startswith("on") for key in attrs))
                    url = attrs.get("href") or attrs.get("src")
                    if url:
                        self.assertNotIn("templates/", url)
                        if url.startswith("/static/"):
                            with self.client.get(url) as asset:
                                self.assertEqual(asset.status_code, 200)

    def test_demo_is_explicit_and_preserved_between_pages(self):
        html = self.client.get("/feedback?mode=demo").get_data(as_text=True)
        self.assertIn("Demo preview", html)
        self.assertIn('href="/completion?mode=demo"', html)
        self.assertIn('data-mode="demo"', html)
        live = self.client.get("/feedback").get_data(as_text=True)
        self.assertIn('data-mode="api"', live)
        self.assertNotIn("Demo preview —", live)

    def test_scenario_does_not_include_feedback_or_scores(self):
        html = self.client.get("/scenario?mode=demo").get_data(as_text=True)
        self.assertNotIn('id="feedback-score"', html)
        self.assertNotIn('id="outcome-label"', html)
        self.assertNotIn("feedback.json\" defer", html)
        with self.client.get("/static/demo/scenario.json") as response:
            scenario = response.get_json()
        self.assertNotIn("score", scenario)
        self.assertNotIn("outcome", scenario)
        self.assertEqual({choice["id"] for choice in scenario["choices"]}, {"A", "B", "C"})

    def test_demo_file_has_all_three_requested_examples(self):
        with self.client.get("/static/demo/feedback.json") as response:
            data = response.get_json()
        for option, outcome, score in (("A", "safe", 10), ("B", "risky", 4), ("C", "harmful", 0)):
            with self.subTest(option=option):
                self.assertEqual(data[option]["outcome"], outcome)
                self.assertEqual(data[option]["score"], score)
                self.assertEqual(len(data[option]["warning_signs"]), 3)

    def test_score_is_empty_until_a_valid_result_is_loaded(self):
        html = self.client.get("/completion").get_data(as_text=True)
        self.assertIn('<span id="final-score"></span>', html)
        self.assertIn('id="completion-screen"', html)
        self.assertIn('id="missing-result"', html)

    def test_generated_urls_respect_a_url_prefix(self):
        html = self.client.get("/", environ_overrides={"SCRIPT_NAME": "/training"}).get_data(as_text=True)
        self.assertIn('data-scenario-url="/training/scenario"', html)
        self.assertIn('data-answer-api="/training/api/answer"', html)
        self.assertIn('/training/static/css/style.css', html)


if __name__ == "__main__":
    unittest.main()
