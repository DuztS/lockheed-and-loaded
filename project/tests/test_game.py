"""Automated acceptance checks for the first development target (owner: Xu).

Required checks from docs/ACCEPTANCE_CHECKLIST.md:
    DEV-01  Valid answer
    DEV-02  Invalid option
    DEV-03  Duplicate answer
    SEC-01  False client score

Supporting checks (useful evidence, not part of the four required):
    start response is public-only, run IDs are unpredictable,
    options B and C score correctly, each option returns its own feedback,
    other invalid option values are rejected, a wrong scenario_id is
    rejected, missing/unknown runs are rejected.

Sources: README "First development target", First Development Session Plan
(API contract and four tests), Log 3 Team Delivery Plan (development test
focus) and PLD Log 2 (server checks types, values and lengths).

Run from the project/ folder:
    python -m pytest tests/test_game.py -v
or, without activating the virtual environment (Windows):
    .\\.venv\\Scripts\\python.exe -m pytest tests/test_game.py -v

The tests talk to Flask only through its test client, as game.js would, so
they don't depend on how app.py stores runs in memory.
"""

import sys
from pathlib import Path

import pytest

# project/ is the parent of tests/; make app.py importable from anywhere.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app as app_module  # project/app.py

# ---------------------------------------------------------------------------
# Agreed API contract (README "First development target"), confirmed against
# app.py and scenarios.py on 13 November 2026. If a field name changes in
# app.py or game.js, change it only here.
# ---------------------------------------------------------------------------
START_URL = "/api/start"
ANSWER_URL = "/api/answer"

SCENARIO_ID = "it-reset-01"
SCENARIO_TITLE = "Urgent account verification"

# Server-defined results from the README: A safe 10, B risky 4, C harmful 0.
EXPECTED_RESULTS = {
    "A": ("safe", 10),
    "B": ("risky", 4),
    "C": ("harmful", 0),
}
SAFE_OPTION = "A"
SAFE_OUTCOME, SAFE_SCORE = EXPECTED_RESULTS[SAFE_OPTION]
INVALID_OPTION = "Z"
FALSE_SCORE = 9999

# /api/start response
RUN_ID_FIELD = "run_id"
SCENARIO_FIELD = "scenario"
SCENARIO_ID_FIELD = "id"
SCENARIO_TITLE_FIELD = "title"
MESSAGE_FIELD = "message"
CHOICES_FIELD = "choices"
CHOICE_ID_FIELD = "id"

# /api/answer response (names fixed by the README)
OUTCOME_FIELD = "outcome"
CONSEQUENCE_FIELD = "consequence"
WARNING_SIGNS_FIELD = "warning_signs"
NEXT_TIME_FIELD = "next_time"
SCORE_FIELD = "score"
ERROR_FIELD = "error"

# Nothing that reveals the answer may appear before submission.
HIDDEN_KEYS = {
    "score", "scores", "points", "outcome", "outcomes", "correct",
    "is_correct", "consequence", "warning_signs", "next_time", "feedback",
}


# ---------------------------------------------------------------------------
# Fixtures and helpers
# ---------------------------------------------------------------------------
@pytest.fixture
def client(monkeypatch, tmp_path):
    """Flask test client. Uses create_app() if app.py provides one (which also
    gives each test a fresh in-memory store), otherwise the module's app."""
    if hasattr(app_module, "create_app"):
        flask_app = app_module.create_app()
    else:
        flask_app = app_module.app
    monkeypatch.setitem(flask_app.config, "TESTING", True)
    monkeypatch.setitem(flask_app.config, "SCENARIO_DATABASE", tmp_path / "scenarios.sqlite3")
    monkeypatch.setattr(app_module, "RUNS", {})
    monkeypatch.setattr(app_module, "START_REQUESTS", {})
    with flask_app.test_client() as test_client:
        yield test_client


def start_run(client):
    """Start a fresh run. Returns (run_id, scenario_id, full response body)."""
    response = client.post(START_URL)
    assert response.status_code == 200, response.get_data(as_text=True)
    body = response.get_json()
    assert body is not None, "/api/start should return JSON"
    run_id = body.get(RUN_ID_FIELD)
    assert run_id, f"start response has no {RUN_ID_FIELD!r}"
    scenario_id = body[SCENARIO_FIELD][SCENARIO_ID_FIELD]
    return run_id, scenario_id, body


def submit_answer(client, run_id, scenario_id, option_id, **extra_fields):
    """POST an answer. extra_fields lets a test add fields such as a fake score."""
    payload = {
        "run_id": run_id,
        "scenario_id": scenario_id,
        "option_id": option_id,
        **extra_fields,
    }
    return client.post(ANSWER_URL, json=payload)


def walk(data):
    """Yield every (key, value) pair in nested JSON, at any depth."""
    if isinstance(data, dict):
        for key, value in data.items():
            yield key, value
            yield from walk(value)
    elif isinstance(data, list):
        for item in data:
            yield from walk(item)


def assert_clear_error(response, expected_status=None):
    """Check for a JSON error with a readable message and return the body.
    With no expected_status, any 4xx is accepted."""
    if expected_status is None:
        assert 400 <= response.status_code < 500, response.get_data(as_text=True)
    else:
        assert response.status_code == expected_status, response.get_data(as_text=True)
    body = response.get_json()
    assert body is not None, "error responses should be JSON"
    message = body.get(ERROR_FIELD)
    assert isinstance(message, str) and message.strip(), "error message missing"
    return body


def assert_complete_feedback(body):
    """Outcome, consequence, three warning signs, one next-time action, score."""
    for field in (OUTCOME_FIELD, CONSEQUENCE_FIELD, NEXT_TIME_FIELD):
        value = body.get(field)
        assert isinstance(value, str) and value.strip(), f"feedback missing {field!r}"
    signs = body.get(WARNING_SIGNS_FIELD)
    assert isinstance(signs, list) and len(signs) == 3, "expected three warning signs"
    assert all(isinstance(sign, str) and sign.strip() for sign in signs)
    assert len(set(signs)) == 3, "the three warning signs should be different"
    assert isinstance(body.get(SCORE_FIELD), int), "score should be a number"


# ---------------------------------------------------------------------------
# DEV-01 Valid answer
# ---------------------------------------------------------------------------
def test_dev_01_valid_answer(client):
    run_id, scenario_id, _ = start_run(client)

    response = submit_answer(client, run_id, scenario_id, SAFE_OPTION)

    assert response.status_code == 200, response.get_data(as_text=True)
    body = response.get_json()
    assert body[OUTCOME_FIELD] == SAFE_OUTCOME
    assert body[SCORE_FIELD] == SAFE_SCORE
    assert_complete_feedback(body)


# ---------------------------------------------------------------------------
# DEV-02 Invalid option
# ---------------------------------------------------------------------------
def test_dev_02_invalid_option(client):
    run_id, scenario_id, _ = start_run(client)

    rejected = submit_answer(client, run_id, scenario_id, INVALID_OPTION)
    body = assert_clear_error(rejected, 400)
    assert body.get(SCORE_FIELD) in (None, 0), "invalid option must not award points"

    # The rejected option must not use up the run: a valid answer still works
    # and awards exactly the normal score.
    retry = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
    assert retry.status_code == 200, retry.get_data(as_text=True)
    assert retry.get_json()[SCORE_FIELD] == SAFE_SCORE


# ---------------------------------------------------------------------------
# DEV-03 Duplicate answer
# ---------------------------------------------------------------------------
def test_dev_03_duplicate_answer(client):
    run_id, scenario_id, _ = start_run(client)

    first = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
    assert first.status_code == 200, first.get_data(as_text=True)
    assert first.get_json()[SCORE_FIELD] == SAFE_SCORE

    second = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
    body = assert_clear_error(second, 409)
    # If the 409 reports a score at all, it must still be the single award.
    assert body.get(SCORE_FIELD) in (None, SAFE_SCORE), "score changed twice"


# ---------------------------------------------------------------------------
# SEC-01 False client score
# ---------------------------------------------------------------------------
def test_sec_01_false_client_score(client):
    run_id, scenario_id, _ = start_run(client)

    response = submit_answer(client, run_id, scenario_id, SAFE_OPTION,
                             score=FALSE_SCORE)
    body = response.get_json() or {}
    assert FALSE_SCORE not in [value for _, value in walk(body)], \
        "server echoed or awarded the client-supplied score"

    if response.status_code == 200:
        # Server ignored the field: only the server-defined score is awarded.
        assert body[OUTCOME_FIELD] == SAFE_OUTCOME
        assert body[SCORE_FIELD] == SAFE_SCORE
    else:
        # Server rejected the request: nothing awarded, and a normal request
        # on the same run can still award only the server-defined score.
        assert_clear_error(response)
        assert body.get(SCORE_FIELD) in (None, 0)
        follow_up = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
        assert follow_up.status_code == 200, follow_up.get_data(as_text=True)
        assert follow_up.get_json()[SCORE_FIELD] == SAFE_SCORE


# ---------------------------------------------------------------------------
# Supporting checks
# ---------------------------------------------------------------------------
def test_start_returns_public_scenario_only(client):
    _, _, body = start_run(client)
    scenario = body[SCENARIO_FIELD]

    assert scenario[SCENARIO_ID_FIELD] == SCENARIO_ID
    assert scenario[SCENARIO_TITLE_FIELD] == SCENARIO_TITLE
    message = scenario.get(MESSAGE_FIELD)
    assert isinstance(message, str) and message.strip(), "scenario message missing"

    choice_ids = [choice[CHOICE_ID_FIELD] for choice in scenario[CHOICES_FIELD]]
    assert sorted(choice_ids) == sorted(EXPECTED_RESULTS), "expected choices A, B, C"

    leaked = {key for key, _ in walk(body)} & HIDDEN_KEYS
    assert not leaked, f"start response reveals answer data: {leaked}"


def test_start_gives_unpredictable_run_ids(client):
    first_id, _, _ = start_run(client)
    second_id, _, _ = start_run(client)

    assert isinstance(first_id, str)
    assert first_id != second_id, "each start must create a new run"
    # A short or sequential ID (1, 2, 3...) could be guessed by another player.
    assert len(first_id) >= 16, "run_id looks too short to be unpredictable"


@pytest.mark.parametrize("option_id", ["B", "C"])
def test_options_b_and_c_return_server_results(client, option_id):
    expected_outcome, expected_score = EXPECTED_RESULTS[option_id]
    run_id, scenario_id, _ = start_run(client)

    response = submit_answer(client, run_id, scenario_id, option_id)

    assert response.status_code == 200, response.get_data(as_text=True)
    body = response.get_json()
    assert body[OUTCOME_FIELD] == expected_outcome
    assert body[SCORE_FIELD] == expected_score
    assert_complete_feedback(body)


def test_each_option_returns_its_own_feedback(client):
    # Each option has its own consequence and next-time action in the session
    # plan, so the server must not return the same feedback for every choice.
    # Exact wording is not checked: it may change after usability testing.
    consequences, next_times = set(), set()
    for option_id in EXPECTED_RESULTS:
        run_id, scenario_id, _ = start_run(client)
        response = submit_answer(client, run_id, scenario_id, option_id)
        assert response.status_code == 200, response.get_data(as_text=True)
        body = response.get_json()
        consequences.add(body[CONSEQUENCE_FIELD])
        next_times.add(body[NEXT_TIME_FIELD])

    assert len(consequences) == 3, "options share the same consequence"
    assert len(next_times) == 3, "options share the same next-time action"


@pytest.mark.parametrize(
    "option_value",
    [None, "", 1, "<script>alert(1)</script>", "A" * 1000],
    ids=["missing", "empty", "number", "script-like", "overlong"],
)
def test_other_invalid_option_values_are_rejected(client, option_value):
    run_id, scenario_id, _ = start_run(client)
    payload = {"run_id": run_id, "scenario_id": scenario_id}
    if option_value is not None:
        payload["option_id"] = option_value

    rejected = client.post(ANSWER_URL, json=payload)

    body = assert_clear_error(rejected, 400)
    assert body.get(SCORE_FIELD) in (None, 0), "invalid option must not award points"
    # As in DEV-02, the rejected request must not use up the run.
    retry = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
    assert retry.status_code == 200, retry.get_data(as_text=True)
    assert retry.get_json()[SCORE_FIELD] == SAFE_SCORE


def test_wrong_scenario_id_is_rejected(client):
    run_id, scenario_id, _ = start_run(client)

    rejected = submit_answer(client, run_id, "it-reset-99", SAFE_OPTION)

    body = assert_clear_error(rejected)
    assert body.get(SCORE_FIELD) in (None, 0), "wrong scenario must not award points"
    retry = submit_answer(client, run_id, scenario_id, SAFE_OPTION)
    assert retry.status_code == 200, retry.get_data(as_text=True)
    assert retry.get_json()[SCORE_FIELD] == SAFE_SCORE


@pytest.mark.parametrize("run_id", [None, "", "not-a-real-run"],
                         ids=["missing", "empty", "unknown"])
def test_missing_or_unknown_run_is_rejected(client, run_id):
    payload = {"scenario_id": SCENARIO_ID, "option_id": SAFE_OPTION}
    if run_id is not None:
        payload["run_id"] = run_id

    response = client.post(ANSWER_URL, json=payload)

    body = assert_clear_error(response)
    assert body.get(SCORE_FIELD) in (None, 0), "rejected run must not award points"
# TODO (Xu): Test valid, invalid, duplicate and false-score answer requests.
