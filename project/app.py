from collections import deque
from math import ceil
from pathlib import Path
import secrets
from random import SystemRandom
from threading import Lock
from time import monotonic

from flask import Flask, jsonify, render_template, request, url_for
from werkzeug.exceptions import RequestEntityTooLarge
from scenarios import load_catalogue

app = Flask(__name__)
app.config.update(
    SCENARIO_DATABASE=Path(app.instance_path) / "scenarios.sqlite3",
    RUN_IDLE_SECONDS=1800,
    MAX_CONTENT_LENGTH=4 * 1024,
    START_LIMIT_REQUESTS=12,
    START_LIMIT_WINDOW_SECONDS=60,
)

RUNS = {}
RUN_LOCK = Lock()
START_REQUESTS = {}
START_LIMIT_LOCK = Lock()


def error(message, status):
    return jsonify({"error": message}), status


@app.before_request
def enforce_api_body_limit():
    if request.path.startswith("/api/"):
        # Flask enforces MAX_CONTENT_LENGTH on read. Read even routes that do not parse JSON.
        request.get_data()


@app.errorhandler(RequestEntityTooLarge)
def oversized_request(_exception):
    return error(f"Request body exceeds the {app.config['MAX_CONTENT_LENGTH']}-byte limit.", 413)


@app.after_request
def prevent_api_caching(response):
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.context_processor
def frontend_context():
    mode = "demo" if request.args.get("mode") == "demo" else "api"

    def page_url(endpoint):
        return url_for(endpoint, mode="demo") if mode == "demo" else url_for(endpoint)

    return {"mode": mode, "page_url": page_url}


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/overview")
def overview():
    return render_template("overview.html")


@app.get("/scenario")
def scenario():
    return render_template("scenario.html")


@app.get("/feedback")
def feedback():
    return render_template("feedback.html")


@app.get("/completion")
def completion():
    return render_template("completion.html")


def expire_runs(now):
    for run_id in list(RUNS):
        if now - RUNS[run_id]["last_active"] >= app.config["RUN_IDLE_SECONDS"]:
            del RUNS[run_id]


def get_run(run_id):
    now = monotonic()
    expire_runs(now)
    run = RUNS.get(run_id)
    if run is not None:
        run["last_active"] = now
    return run


def current_entry(run):
    return run["catalogue"][run["index"]]


def available_positions(run):
    return [
        position for position, entry in enumerate(run["catalogue"])
        if entry["scenario"]["id"] not in run["results"]
    ]


def run_view(run_id, run):
    index = run["index"]
    catalogue = run["catalogue"]
    results = run["results"]
    result = results.get(current_entry(run)["scenario"]["id"])
    complete = len(results) == len(catalogue)
    maximum = sum(max(choice["score"] for choice in entry["answers"].values()) for entry in catalogue)
    overview = []
    for entry in catalogue:
        scenario = entry["scenario"]
        row = {key: scenario[key] for key in ("id", "title", "channel")}
        if saved := results.get(scenario["id"]):
            row["result"] = {key: saved[key] for key in ("outcome", "score", "maximum")}
        overview.append(row)
    view = {
        "run_id": run_id,
        "scenario": current_entry(run)["scenario"],
        "position": index + 1,
        "total": len(catalogue),
        "result": result,
        "complete": complete,
        "progress": {"earned": run["score"], "possible": maximum, "completed": len(results)},
        "overview": overview,
    }
    if complete:
        view["summary"] = {
            "score": run["score"],
            "maximum": maximum,
            "results": [results[entry["scenario"]["id"]] for entry in catalogue],
        }
    return view


def reserve_start(address):
    """Return seconds until a start is available, or zero when it is allowed."""
    limit = app.config["START_LIMIT_REQUESTS"]
    window = app.config["START_LIMIT_WINDOW_SECONDS"]
    with START_LIMIT_LOCK:
        now = monotonic()
        cutoff = now - window
        for stale_address in [key for key, times in START_REQUESTS.items() if times[-1] <= cutoff]:
            del START_REQUESTS[stale_address]
        times = START_REQUESTS.setdefault(address, deque())
        while times and times[0] <= cutoff:
            times.popleft()
        if len(times) >= limit:
            return ceil(times[0] + window - now)
        times.append(now)
        return 0


@app.post("/api/start")
def start():
    retry_after = reserve_start(request.remote_addr or "unknown")
    if retry_after:
        response = jsonify({"error": f"Too many game starts. Try again in {retry_after} seconds."})
        response.headers["Retry-After"] = str(retry_after)
        return response, 429

    database = Path(app.config["SCENARIO_DATABASE"])
    database.parent.mkdir(parents=True, exist_ok=True)
    catalogue = load_catalogue(database)
    if not catalogue:
        return error("No scenarios are available.", 503)

    # Shuffle each run independently; stable option IDs still identify the server answers.
    rng = SystemRandom()
    for entry in catalogue:
        rng.shuffle(entry["scenario"]["choices"])

    run_id = secrets.token_urlsafe(24)
    now = monotonic()
    run = {"catalogue": catalogue, "index": 0, "results": {}, "score": 0, "last_active": now}
    with RUN_LOCK:
        expire_runs(now)
        RUNS[run_id] = run
        return jsonify(run_view(run_id, run))


def run_request(*fields):
    data = request.get_json(silent=True)
    if isinstance(data, dict) and all(isinstance(data.get(field), str) and data[field] for field in fields):
        return data
    return None


@app.post("/api/run")
def run_status():
    data = run_request("run_id")
    if not data:
        return error("A run ID is required.", 400)
    with RUN_LOCK:
        run = get_run(data["run_id"])
        if run is None:
            return error("This run is unavailable or has expired. Return to start.", 404)
        return jsonify(run_view(data["run_id"], run))


@app.post("/api/answer")
def answer():
    data = run_request("run_id", "scenario_id", "option_id")
    if not data:
        return error("run_id, scenario_id and option_id are required.", 400)

    scenario_id = data["scenario_id"]
    option_id = data["option_id"]
    with RUN_LOCK:
        run = get_run(data["run_id"])
        if run is None:
            return error("This run is unavailable or has expired. Return to start.", 404)
        if scenario_id in run["results"]:
            return error("This scenario has already been answered.", 409)

        entry = current_entry(run)
        scenario = entry["scenario"]
        if scenario_id != scenario["id"]:
            return error("This scenario is not the current round.", 400)
        if option_id not in entry["answers"]:
            return error("Invalid option.", 400)

        choice = next(choice for choice in scenario["choices"] if choice["id"] == option_id)
        result = {
            **entry["answers"][option_id],
            "title": scenario["title"],
            "choice": choice["text"],
            "maximum": max(answer["score"] for answer in entry["answers"].values()),
        }
        run["results"][scenario_id] = result
        run["score"] += result["score"]
        return jsonify(result)


@app.post("/api/next")
def next_scenario():
    data = run_request("run_id", "scenario_id")
    if not data:
        return error("A run ID and scenario ID are required.", 400)
    with RUN_LOCK:
        run = get_run(data["run_id"])
        if run is None:
            return error("This run is unavailable or has expired. Return to start.", 404)

        scenario_id = current_entry(run)["scenario"]["id"]
        if data["scenario_id"] != scenario_id or scenario_id not in run["results"]:
            return error("Finish the current scenario before continuing.", 409)
        unfinished = available_positions(run)
        if unfinished:
            run["index"] = next((position for position in unfinished if position > run["index"]), unfinished[0])
        return jsonify(run_view(data["run_id"], run))


@app.post("/api/select")
def select_scenario():
    data = run_request("run_id", "scenario_id")
    if not data:
        return error("A run ID and scenario ID are required.", 400)
    with RUN_LOCK:
        run = get_run(data["run_id"])
        if run is None:
            return error("This run is unavailable or has expired. Return to start.", 404)

        for position, entry in enumerate(run["catalogue"]):
            if entry["scenario"]["id"] == data["scenario_id"]:
                run["index"] = position
                return jsonify(run_view(data["run_id"], run))
        return error("This challenge is not part of your run.", 400)


@app.post("/api/report")
def report():
    data = run_request("run_id", "scenario_id")
    if not data:
        return error("A run ID and scenario ID are required.", 400)
    with RUN_LOCK:
        run = get_run(data["run_id"])
        if run is None:
            return error("This run is unavailable or has expired. Return to start.", 404)

        entry = current_entry(run)
        scenario_id = entry["scenario"]["id"]
        if data["scenario_id"] != scenario_id or scenario_id in run["results"] or not entry["report_feedback"]:
            return error("Reporting is unavailable for this scenario.", 409)
        return jsonify({"message": entry["report_feedback"]})


@app.post("/api/leave")
def leave():
    data = run_request("run_id")
    if not data:
        return error("A run ID is required.", 400)
    with RUN_LOCK:
        RUNS.pop(data["run_id"], None)
    return "", 204
