# lockheed-and-loaded
BAE systems got nothing on us
for we are lockheed and loaded
this is a test

## Run the frontend and backend together

One HTTPS Flask server runs both: it serves the HTML/CSS/JavaScript frontend and the
`/api/start` and `/api/answer` backend routes.

### Windows (PowerShell)

Install Python 3 with the `py` launcher, then download or clone this repository.
Open a terminal in the `lockheed-and-loaded` folder.

First time only:

```powershell
cd project
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start both frontend and backend (from `project/`):

```powershell
.\.venv\Scripts\python.exe -m flask --app app run --port 5050 --cert=adhoc
```

### macOS / Linux

With Python 3 installed, open a terminal in the repository folder. First time only:

```bash
cd project
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Start both frontend and backend (from `project/`):

```bash
.venv/bin/python -m flask --app app run --port 5050 --cert=adhoc
```

### Play and stop

Open **https://127.0.0.1:5050/** in your browser. Keep the terminal running.
Start a game, select an answer, confirm it, and follow the feedback through to
the final score. This uses the real backend; `?mode=demo` uses sample results.
Press **Ctrl+C** in the terminal to stop both parts.

Flask generates a temporary self-signed certificate for local development, so
your browser will show a certificate warning. For this local address, use the
browser's Advanced / Continue option if available. The warning can return after
a server restart. A published site needs a trusted certificate and a production
server; this command is for local development.

Already set up the project before HTTPS was added? Run the dependency install
command for your operating system again to install `cryptography`, then restart
using the HTTPS command above. Pages and API requests use the same HTTPS server.

Next time, open a terminal in `project/` and run just the start command for your
operating system. Each teammate creates their own `.venv` during setup.

If Python is missing, install Python 3 and reopen the terminal. On Linux, a
missing `venv` module may require your distribution's Python venv package.
If port 5050 is busy, use `--port 5051` and open https://127.0.0.1:5051/ instead.
Always open the browser URL above so Flask can render the templates.
Restarting the server clears in-memory game runs; start a fresh game afterwards.

See [the project README](project/README.md) for architecture and test commands.
See [Werkzeug's HTTPS documentation](https://werkzeug.palletsprojects.com/en/stable/serving/#adhoc-certificates) for temporary certificate details.
