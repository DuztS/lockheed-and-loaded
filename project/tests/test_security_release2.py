"""Release 2 security regression checks using Flask's in-process test client."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import app as app_module


class SecurityRelease2Test(unittest.TestCase):
    def setUp(self):
        temp_dir = self.enterContext(TemporaryDirectory())
        self.app = app_module.app
        database = Path(temp_dir) / "scenarios.sqlite3"
        self.enterContext(patch.dict(self.app.config, TESTING=True, SCENARIO_DATABASE=database))
        self.enterContext(patch.object(app_module, "RUNS", {}))
        self.enterContext(patch.object(app_module, "START_REQUESTS", {}))
        self.clock = self.enterContext(patch.object(app_module, "monotonic", return_value=100))
        self.client = self.app.test_client()

    def start(self):
        response = self.client.post("/api/start")
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def post(self, action, run_id, **fields):
        return self.client.post(f"/api/{action}", json={"run_id": run_id, **fields})

    def test_sec07_oversize_body_returns_413_without_changing_progress(self):
        run = self.start()
        run_id = run["run_id"]
        scenario_id = run["scenario"]["id"]
        oversized = self.post("answer", run_id, scenario_id=scenario_id, option_id="A",
                              notes="x" * self.app.config["MAX_CONTENT_LENGTH"])
        self.assertEqual(oversized.status_code, 413)
        self.assertEqual(oversized.headers["Cache-Control"], "no-store")
        self.assertIn("byte limit", oversized.get_json()["error"])
        self.assertEqual(self.post("run", run_id).get_json()["progress"], run["progress"])

        valid = self.post("answer", run_id, scenario_id=scenario_id, option_id="A")
        self.assertEqual(valid.status_code, 200)
        self.assertEqual(valid.get_json()["score"], 10)

    def test_sec07_start_also_enforces_body_limit(self):
        limit = self.app.config["MAX_CONTENT_LENGTH"]
        refused = self.client.post("/api/start", data=b"x" * (limit + 1))
        self.assertEqual(refused.status_code, 413)
        self.assertEqual(app_module.RUNS, {})
        self.assertEqual(app_module.START_REQUESTS, {})

        at_limit = self.client.post("/api/start", data=b"x" * limit)
        self.assertEqual(at_limit.status_code, 200)

    def test_sec07_start_rate_limit_resets_after_window(self):
        self.app.config.update(START_LIMIT_REQUESTS=2, START_LIMIT_WINDOW_SECONDS=60)
        first = self.start()
        self.clock.return_value = 110
        self.start()

        limited = self.client.post("/api/start")
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.headers["Retry-After"], "50")
        self.assertIn("Too many game starts", limited.get_json()["error"])
        self.assertEqual(len(app_module.RUNS), 2)
        self.assertEqual(self.post("run", first["run_id"]).status_code, 200)

        other_client = self.client.post("/api/start", environ_overrides={"REMOTE_ADDR": "192.0.2.10"})
        self.assertEqual(other_client.status_code, 200)
        self.clock.return_value = 160
        self.assertEqual(self.client.post("/api/start").status_code, 200)

    def test_sec03_switch_and_review_do_not_allow_rescoring(self):
        run = self.start()
        run_id = run["run_id"]
        challenge_two, challenge_four = (run["overview"][index]["id"] for index in (1, 3))

        selected = self.post("select", run_id, scenario_id=challenge_two)
        self.assertEqual(selected.status_code, 200)
        first = self.post("answer", run_id, scenario_id=challenge_two, option_id="B")
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.get_json()["score"], 10)

        selected = self.post("select", run_id, scenario_id=challenge_four)
        self.assertEqual(selected.status_code, 200)
        second = self.post("answer", run_id, scenario_id=challenge_four, option_id="C")
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.get_json()["score"], 4)

        review = self.post("select", run_id, scenario_id=challenge_two).get_json()
        self.assertEqual(review["result"], first.get_json())
        self.assertEqual(review["progress"], {"earned": 14, "possible": 60, "completed": 2})
        completed = {row["id"] for row in review["overview"] if "result" in row}
        self.assertEqual(completed, {challenge_two, challenge_four})

        duplicate = self.post("answer", run_id, scenario_id=challenge_two, option_id="C")
        self.assertEqual(duplicate.status_code, 409)
        current = self.post("run", run_id).get_json()
        self.assertEqual(current["progress"], review["progress"])
        self.assertEqual(current["result"], review["result"])

    def test_sec10_anonymous_run_expires_after_inactivity_and_restart_is_clean(self):
        self.app.config["RUN_IDLE_SECONDS"] = 5
        run = self.start()
        run_id = run["run_id"]
        scenario_id = run["scenario"]["id"]
        self.assertEqual(self.post("answer", run_id, scenario_id=scenario_id, option_id="A").status_code, 200)
        self.assertEqual(set(app_module.RUNS[run_id]),
                         {"catalogue", "index", "results", "score", "last_active"})

        self.clock.return_value = 104
        active = self.post("run", run_id)
        self.assertEqual(active.status_code, 200)
        self.assertEqual(active.get_json()["progress"]["earned"], 10)

        self.clock.return_value = 109
        expired = self.post("run", run_id)
        self.assertEqual(expired.status_code, 404)
        self.assertNotIn(run_id, app_module.RUNS)

        fresh = self.start()
        self.assertNotEqual(fresh["run_id"], run_id)
        self.assertEqual(fresh["progress"], {"earned": 0, "possible": 60, "completed": 0})

    def test_sec10_leave_removes_the_run_immediately(self):
        run_id = self.start()["run_id"]
        self.assertEqual(self.post("leave", run_id).status_code, 204)
        self.assertEqual(self.post("run", run_id).status_code, 404)
        self.assertNotIn(run_id, app_module.RUNS)


if __name__ == "__main__":
    unittest.main()
