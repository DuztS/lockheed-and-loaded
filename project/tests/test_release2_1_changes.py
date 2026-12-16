"""Regression checks for local answer-order and presentation improvements."""
from contextlib import closing
import json
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import app as app_module
from scenarios import load_catalogue, SEED


class Release21ChangesTest(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(TemporaryDirectory())
        self.database = Path(temp) / "scenarios.sqlite3"
        self.enterContext(patch.dict(app_module.app.config, TESTING=True, SCENARIO_DATABASE=self.database))
        self.enterContext(patch.object(app_module, "RUNS", {}))
        self.enterContext(patch.object(app_module, "START_REQUESTS", {}))
        self.client = app_module.app.test_client()

    def start(self):
        response = self.client.post("/api/start")
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def action(self, action, run_id, **fields):
        response = self.client.post(f"/api/{action}", json={"run_id": run_id, **fields})
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def test_shuffle_per_run_preserves_ids_and_scores(self):
        seed = json.loads(SEED.read_text())
        original = {e["scenario"]["id"]: e for e in seed}
        # Force two independent permutations to test deterministically without relying
        # on chance (a random order is allowed to repeat on any individual scenario).
        with patch.object(app_module, "SystemRandom") as rng:
            rng.return_value.shuffle.side_effect = lambda choices: choices.reverse()
            first = self.start()
            rng.return_value.shuffle.side_effect = lambda choices: choices.append(choices.pop(0))
            second = self.start()
        for row in first["overview"]:
            sid = row["id"]
            a = self.action("select", first["run_id"], scenario_id=sid)
            b = self.action("select", second["run_id"], scenario_id=sid)
            ids = lambda view: [c["id"] for c in view["scenario"]["choices"]]
            self.assertNotEqual(ids(a), ids(b))
            self.assertEqual(sorted(ids(a)), sorted(original[sid]["answers"]))
            self.assertEqual(ids(a), ids(self.action("run", first["run_id"])))
            # Selecting the first displayed answer must score its original ID.
            choice = a["scenario"]["choices"][0]
            result = self.action("answer", first["run_id"], scenario_id=sid, option_id=choice["id"])
            self.assertEqual(result["score"], original[sid]["answers"][choice["id"]]["score"])
            self.assertEqual(result["choice"], choice["text"])
            review = self.action("select", first["run_id"], scenario_id=sid)
            self.assertEqual(ids(review), ids(a))
            self.assertEqual(review["result"], result)
        self.assertEqual(self.action("run", first["run_id"])["progress"]["completed"], 6)

    def test_existing_sqlite_titles_are_refreshed_without_overwriting_answers(self):
        initial = load_catalogue(self.database)[0]
        stored = dict(initial["scenario"], title="Urgent account verification", introduction="Old text")
        with closing(sqlite3.connect(self.database)) as db, db:
            db.execute("UPDATE scenarios SET public_data = ? WHERE scenario_id = ?",
                       (json.dumps(stored), stored["id"]))
        updated = load_catalogue(self.database)[0]
        self.assertEqual(updated["scenario"]["title"], "Account verification")
        self.assertEqual(updated["scenario"]["introduction"], initial["scenario"]["introduction"])
        self.assertEqual(updated["answers"], initial["answers"])
        self.assertEqual(updated["scenario"]["choices"], initial["scenario"]["choices"])

    def test_neutral_titles_and_issue_label(self):
        view = self.start()
        self.assertEqual([row["title"] for row in view["overview"]], [
            "Account verification", "Incoming IT support call", "Document invitation",
            "Account sign-in request", "Induction attendance", "Equipment collection"
        ])
        html = self.client.get("/scenario").get_data(as_text=True)
        self.assertIn(">Report an issue</button>", html)
        self.assertNotIn("left-session-screen", html)
