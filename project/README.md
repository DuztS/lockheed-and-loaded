# KV6014 cybersecurity onboarding game

CoreSense is a free, anonymous browser game for final-year students, technical or non-technical, about to start their first graduate job. It lets them practise recognising workplace security risks and learn from the consequences of their decisions.

## Release 2.1 scope

Release 2.1 added neutral challenge titles, the Report an issue label, softer feedback headings, a shorter Leave flow, shuffled answer positions and arrow keys on the challenge overview.

CoreSense includes six challenges across email, phone calls, shared documents, sign-in prompts and workplace chat. Players can choose any challenge or play in order, review completed challenges without answering again, and see a final debrief with their scores. Answer positions are randomised at the start of each run and stay consistent during that run. The game is untimed and requires no account. Players can use Tab and the arrow keys to navigate challenges and answers.

Flask validates and scores answers. The server keeps each playthrough in memory, and the browser retains its run ID in session storage. The labelled demo uses sample data from the original email challenge. SQLite stores the approved scenario catalogue. Leaderboards, account registration, interactive voice calls and branching rounds are outside this version.

## Local setup

Run one Flask server for both the pages and the API. Use Python 3.11 or newer. Open a terminal in the root of the extracted or cloned repository before the first setup.

**macOS / Linux**

```bash
cd project
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m flask --app app run --host 127.0.0.1 --port 5050
```

**Windows (PowerShell)**

```powershell
py -3 --version
cd .\project
Test-Path .\requirements.txt
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m flask --app app run --host 127.0.0.1 --port 5050
```

On Windows, `Test-Path` should return `True`. If it returns `False`, find the directory containing `app.py` and `requirements.txt`. If `py` is unavailable but `python --version` shows Python 3.11 or newer, use `python -m venv .venv`. The commands use the virtual environment's interpreter directly.

Open [the local game](http://127.0.0.1:5050/) for the full six-challenge run, or [the labelled demo](http://127.0.0.1:5050/?mode=demo) for sample results. Keep the terminal open while playing and press **Ctrl+C** to stop Flask. On later visits, open a terminal in `project/` and run only the last command for your operating system. If port 5050 is busy, set `--port 5051` and open [port 5051](http://127.0.0.1:5051/).

See the [root setup guide](../README.md#run-the-frontend-and-backend-together) for additional troubleshooting and local HTTPS configuration.

## Pages

| Route | Purpose |
| --- | --- |
| `GET /` | Shows the introduction, consent checkbox and **Start the game** button. |
| `GET /overview` | Lists challenges, recorded outcomes and the running score. Players choose a challenge or start in order. |
| `GET /scenario` | Shows the active challenge, answer choices and simulated issue form. An already answered challenge offers review instead of another attempt. |
| `GET /feedback` | Shows the outcome, score, warning signs and next-time tip for the recorded answer. |
| `GET /completion` | Shows the debrief, final score and points per challenge once all challenges are complete. |

## API endpoints

| Route | Request fields | Purpose |
| --- | --- | --- |
| `POST /api/start` | None | Creates an anonymous run and returns the run ID, scenario and progress. Outcome and feedback for unanswered choices stay on the server. |
| `POST /api/run` | `run_id` | Returns the active challenge, progress and recorded results for the run. |
| `POST /api/select` | `run_id`, `scenario_id` | Selects a challenge and returns its recorded result when available. |
| `POST /api/answer` | `run_id`, `scenario_id`, `option_id` | Validates and scores an answer to the active challenge. A duplicate returns HTTP 409. |
| `POST /api/next` | `run_id`, `scenario_id` | Moves from the current answered challenge to the next unfinished one, or returns the completed run. |
| `POST /api/report` | `run_id`, `scenario_id` | Returns a scenario-specific message for an eligible active challenge. The visible issue form does not call this route. |
| `POST /api/leave` | `run_id` | Removes the run from server memory and returns HTTP 204. |

## Simulated issue reports

The scenario page includes a 200-character form opened by the Report an issue button. Submitting it shows a confirmation and clears the text in the browser. No report text is stored or sent. Separately, the reporting API accepts a request with only the run ID and scenario ID and returns feedback specific to that scenario.

## Scenario data and session storage

Flask seeds the local `instance/scenarios.sqlite3` database from `data/approved_scenarios.json` on the first game start. Later starts append new approved entries and refresh titles and introductions. Existing choices, scores and other data are preserved. If you change other content or the order of existing entries in the seed, rebuild the local database from it. The database is outside the public static directory and is ignored by Git.

Anonymous runs expire after 30 minutes of inactivity. Leaving a game or restarting Flask clears the applicable in-memory run. Flask rejects oversized API request bodies and limits how often each client address can start a game. See the [Release 2 security testing record](docs/RELEASE_2_SECURITY_TESTING.md) for the limits and test evidence.

## Folder structure

```text
project/
|-- app.py
|-- scenarios.py
|-- requirements.txt
|-- README.md
|-- .gitignore
|-- data/
|   `-- approved_scenarios.json
|-- instance/                         Created locally; ignored by Git
|   `-- scenarios.sqlite3
|-- templates/
|   |-- base.html
|   |-- index.html
|   |-- overview.html
|   |-- scenario.html
|   |-- feedback.html
|   |-- completion.html
|   |-- _missing_result.html
|   `-- _run_totals.html
|-- static/
|   |-- css/
|   |   `-- style.css
|   |-- demo/
|   |   |-- scenario.json
|   |   `-- feedback.json
|   |-- images/
|   |   |-- coresense-logo-disc.png
|   |   |-- coresense-logo-ring.png
|   |   `-- logo-circle-line.png
|   `-- js/
|       |-- shared.js
|       |-- game.js
|       |-- overview.js
|       |-- feedback.js
|       `-- completion.js
|-- tests/
|   |-- test_game.py
|   |-- test_frontend_pages.py
|   |-- test_security_release2.py
|   |-- test_release2_1_changes.py
|   |-- test_browser_feedback.py
|   `-- frontend_flow_checks.mjs
`-- docs/
    |-- ACCEPTANCE_CHECKLIST.md
    |-- LOG1_SCENARIO_DRAFTS.md
    |-- RELEASE_2_FEATURE_DEFECTS.md
    |-- RELEASE_2_SECURITY_TESTING.md
    `-- WORK_PLAN.md
```

## Run tests

From `project/`, use the virtual environment you set up above. The pytest command runs API, frontend page, security and Release 2.1 usability checks. DEV-16 uses Playwright for browser feedback checks and is skipped if Playwright is not installed. The two unittest commands let you run the page and Release 2 security checks separately. The optional controller check requires Node.js and uses a mock DOM and API responses. It does not replace browser testing.

**macOS / Linux**

```bash
.venv/bin/python -m pytest tests -q
.venv/bin/python -m unittest discover -s tests -p "test_frontend_pages.py" -v
.venv/bin/python -m unittest discover -s tests -p "test_security_release2.py" -v
CORESENSE_PYTHON="$(pwd)/.venv/bin/python" node tests/frontend_flow_checks.mjs
```

**Windows (PowerShell)**

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_frontend_pages.py" -v
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_security_release2.py" -v
$env:CORESENSE_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
node .\tests\frontend_flow_checks.mjs
```

To run the optional DEV-16 browser feedback test, install Playwright and its Chromium browser in the same virtual environment:

```bash
python -m pip install playwright
python -m playwright install chromium
python -m pytest tests/test_browser_feedback.py -v
```

Use the virtual environment Python in place of `python` if the environment is not activated.

See the [feature defect record](docs/RELEASE_2_FEATURE_DEFECTS.md) for D01 and D02, and the [security testing record](docs/RELEASE_2_SECURITY_TESTING.md) for SEC-03, SEC-07 and SEC-10.

## Release 1 history

Release 1 used a single scenario, `it-reset-01` (Urgent account verification), with one scored answer followed by feedback. SQLite and additional scenarios were outside the initial scope and are included in Release 2. The [work plan](docs/WORK_PLAN.md) and [acceptance checklist](docs/ACCEPTANCE_CHECKLIST.md) record the original development target and handover checks.
