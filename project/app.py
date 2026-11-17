import secrets
from flask import Flask, jsonify, render_template, request, url_for
from scenarios import SCENARIO, SCENARIO_ID, ANSWERS, WARNING_SIGNS

app = Flask(__name__)
RUNS = {}  # run_id -> {"answered": bool, "score": int | None}


def error(message, status):
    return jsonify({"error": message}), status


@app.context_processor
def frontend_context():
    mode = "demo" if request.args.get("mode") == "demo" else "api"

    def page_url(endpoint):
        return url_for(endpoint, mode="demo") if mode == "demo" else url_for(endpoint)

    return {"mode": mode, "page_url": page_url}


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/scenario")
def scenario():
    return render_template("scenario.html")


@app.get("/feedback")
def feedback():
    return render_template("feedback.html")


@app.get("/completion")
def completion():
    return render_template("completion.html")


@app.post("/api/start")
def start():
    run_id = secrets.token_urlsafe(16)
    RUNS[run_id] = {"answered": False, "score": None}
    return jsonify({"run_id": run_id, "scenario": SCENARIO})


@app.post("/api/answer")
def answer():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Request body must be JSON.", 400)

    run_id = data.get("run_id")
    scenario_id = data.get("scenario_id")
    option_id = data.get("option_id")

    if not all(isinstance(v, str) for v in (run_id, scenario_id, option_id)):
        return error("run_id, scenario_id and option_id are required.", 400)

    run = RUNS.get(run_id)
    if run is None:
        return error("Unknown or missing run.", 404)
    if scenario_id != SCENARIO_ID:
        return error("Unknown scenario.", 400)
    if option_id not in ANSWERS:
        return error("Invalid option.", 400)
    if run["answered"]:
        return error("This run has already been answered.", 409)

    result = ANSWERS[option_id]
    run["answered"] = True
    run["score"] = result["score"]  # any client-supplied "score" is never read

    return jsonify({
        "outcome": result["outcome"],
        "consequence": result["consequence"],
        "warning_signs": WARNING_SIGNS,
        "next_time": result["next_time"],
        "score": result["score"],
    })
