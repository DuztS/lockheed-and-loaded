# TODO (Kailah): Create the Flask app and the start and answer routes.

# Frontend page delivery only. Kailah's API/scoring work remains separate.
from flask import Flask, render_template, request, url_for

app = Flask(__name__)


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
