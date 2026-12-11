"""Browser check DEV-16 for F08 Feedback content and display (owner: Xu).

DEV-16  Compare the feedback screen with the server response.
Pass condition (Log 3 plan): outcome, score, consequence, warning signs and
next action on screen match what /api/answer returned.

The test drives a real Chrome page against a live copy of app.py, captures the
actual /api/answer response, then reads the feedback screen and compares.

Setup (one-off):
    pip install playwright
    python -m playwright install chromium
Run from the project/ folder:
    python -m pytest tests/test_browser_feedback.py -v
If Playwright is not installed, this module is skipped.

Record with each run: test ID DEV-16, commit ID (git rev-parse --short HEAD),
date, and the pytest output file.
"""

import sys
import threading
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

sync_api = pytest.importorskip("playwright.sync_api")
from werkzeug.serving import make_server  # noqa: E402

import app as app_module  # noqa: E402

# Page selectors, taken from index.html, scenario.html, feedback.html and
# game.js. If an id changes, change it only here (same rule as test_game.py).
HOME_URL = "/"
ACK_CHECKBOX = "#simulation-acknowledgement"
START_BUTTON = "#start-game-button"
CHOICE_RADIO = "input[name='option_id'][value='{option_id}']"
CONFIRM_BUTTON = "#confirm-choice-button"
FEEDBACK_SCREEN = "#feedback-screen"
FEEDBACK_OUTCOME = "#outcome-label"
FEEDBACK_SCORE = "#feedback-score"
FEEDBACK_CONSEQUENCE = "#feedback-consequence"
FEEDBACK_WARNING_SIGNS = "#feedback-warning-signs li"
FEEDBACK_NEXT_TIME = "#feedback-next-time"

ANSWER_URL_PART = "/api/answer"


@pytest.fixture(scope="module")
def live_server(tmp_path_factory):
    """Run the app with isolated test data on a free local port."""
    database = tmp_path_factory.mktemp("browser-tests") / "scenarios.sqlite3"
    with pytest.MonkeyPatch.context() as patch:
        patch.setitem(app_module.app.config, "TESTING", True)
        patch.setitem(app_module.app.config, "SCENARIO_DATABASE", database)
        patch.setattr(app_module, "RUNS", {})
        patch.setattr(app_module, "START_REQUESTS", {})
        server = make_server("127.0.0.1", 0, app_module.app)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


@pytest.fixture(scope="module")
def browser():
    with sync_api.sync_playwright() as playwright:
        chrome = playwright.chromium.launch()
        yield chrome
        chrome.close()


@pytest.mark.parametrize("option_id", ["A", "B", "C"])
def test_dev_16_feedback_screen_matches_server_response(
        live_server, browser, option_id):
    page = browser.new_page()
    captured = {}

    def capture_answer(route):
        # Read the body here: the page navigates to /feedback straight after
        # the response, which can make the body unavailable later.
        response = route.fetch()
        captured["status"] = response.status
        captured["body"] = response.json()
        route.fulfill(response=response)

    page.route("**" + ANSWER_URL_PART, capture_answer)

    page.goto(live_server + HOME_URL)
    page.check(ACK_CHECKBOX)
    page.click(START_BUTTON)
    page.wait_for_url("**/overview")
    page.click("#play-in-order")
    page.wait_for_url("**/scenario")
    page.check(CHOICE_RADIO.format(option_id=option_id))
    page.click(CONFIRM_BUTTON)
    page.wait_for_url("**/feedback")
    page.wait_for_selector(FEEDBACK_SCREEN, state="visible")

    assert captured.get("status") == 200, captured
    server = captured["body"]

    # The outcome label's wording is set by feedback.js, so compare loosely.
    assert server["outcome"].lower() in page.inner_text(FEEDBACK_OUTCOME).lower()
    assert page.inner_text(FEEDBACK_SCORE).strip() == str(server["score"])
    assert page.inner_text(FEEDBACK_CONSEQUENCE).strip() == server["consequence"]
    assert page.inner_text(FEEDBACK_NEXT_TIME).strip() == server["next_time"]

    shown_signs = [s.strip() for s in
                   page.locator(FEEDBACK_WARNING_SIGNS).all_inner_texts()]
    assert shown_signs == server["warning_signs"]

    page.close()
