# KV6014 cybersecurity onboarding game

A six-person team project building a browser-based game that helps new employees recognise cybersecurity risks and learn from their choices.

## Current state

This is the shared project skeleton. Code files contain TODO comments only; there is no runnable Flask application or implemented test suite yet. The acceptance checklist describes the first development target, not completed features.

## Agreed technology stack

- Python with Flask for page delivery, API routes, input validation and server-controlled scoring.
- HTML, CSS and vanilla JavaScript with `fetch` for the browser journey.
- In-memory run state for the first prototype; no database.
- pytest with Flask's test client for functional and request-manipulation tests.
- Git for local version control and planned team branches.

## Folder structure

The existing repository README remains at the repository root. Application work lives in `project/`:

```text
project/
|-- app.py
|-- scenarios.py
|-- templates/
|   `-- index.html
|-- static/
|   |-- css/
|   |   `-- style.css
|   `-- js/
|       `-- game.js
|-- tests/
|   `-- test_game.py
|-- docs/
|   |-- WORK_PLAN.md
|   `-- ACCEPTANCE_CHECKLIST.md
|-- requirements.txt
|-- README.md
`-- .gitignore
```

`app.py` will hold Flask routes and run state; `scenarios.py` will hold the single scenario and answer rules. The template, CSS and JavaScript will provide the browser journey. Tests and team planning have their own folders.

## Windows setup

Install Python 3 with the Windows Python launcher available as `py`. Open PowerShell in the repository root, then run:

```powershell
cd .\project
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

If PowerShell blocks activation, use the virtual environment's interpreter directly; activation is optional:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Run later commands from `project/`. When returning to an existing environment, activate it again with `.\.venv\Scripts\Activate.ps1`. Use `deactivate` to leave it.

## Run the Flask application

After Kailah defines `app = Flask(__name__)` in `app.py` and implements the page route, run:

```powershell
python -m flask --app app run
```

Open `http://127.0.0.1:5000/` in a browser. Stop the local server with `Ctrl+C`. Without activation, use `.\.venv\Scripts\python.exe -m flask --app app run`.

The command is documented for the implementation handover; it will not start an application from the current placeholder file.

## Run tests

After Xu adds the tests, run:

```powershell
python -m pytest tests/test_game.py -v
```

Without activation, use `.\.venv\Scripts\python.exe -m pytest tests/test_game.py -v`. The placeholder currently collects no tests; pytest exit code 5 means no tests were collected, not that the game passed.

## First development target

Complete one browser-to-Flask journey: start the game, display the single `it-reset-01` scenario (Urgent account verification), submit one of three choices, and show the feedback and score calculated by Flask.

The planned API is:

- `POST /api/start`: return an unpredictable `run_id` and the scenario's ID, title, message and choices. Do not expose answer scores or outcomes before submission.
- `POST /api/answer`: accept `run_id`, `scenario_id` and `option_id`; validate the run and choice; prevent duplicate answers; return `outcome`, `consequence`, `warning_signs`, `next_time` and `score`.

Keep run state in server memory. Option A is safe (10 points), B is risky (4), and C is harmful (0). The browser displays the server response and cannot decide the outcome or score. Feedback includes the outcome, consequence, three warning signs and one next-time action. Complete the run after one accepted answer.

Use [the work plan](docs/WORK_PLAN.md) for owners and branches and [the acceptance checklist](docs/ACCEPTANCE_CHECKLIST.md) for the handover checks. Preserve failures, fixes and retest evidence with the version tested.

## Excluded from the first version

SQLite and other database work, accounts, password storage or authentication, a leaderboard, an admin interface, deployment configuration, additional scenarios and advanced animation are outside this version. A simulated phishing message may mention credentials; the game must not collect real passwords.
