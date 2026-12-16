# CoreSense

Cybersecurity onboarding game by the Lockheed and Loaded team.

## Repository

GitHub: [https://github.com/DuztS/lockheed-and-loaded](https://github.com/DuztS/lockheed-and-loaded). Clone it with `git clone https://github.com/DuztS/lockheed-and-loaded.git`, or download the ZIP from the repository page.

## System details

CoreSense has no accounts, so there are no usernames or passwords to enter. Local play runs over plain HTTP at `http://127.0.0.1:5050`. Each client address can start 12 games a minute; if the game shows "Too many game starts", wait the number of seconds it gives. Restarting Flask clears games in progress.

## Run the frontend and backend together

Run one local Flask server for both the game pages and the scoring API. The
default steps below bind to your own computer at `127.0.0.1`.

### Windows (PowerShell)

Install Python 3.11 or newer, including the Python launcher, and reopen
PowerShell. Open the repository's `lockheed-and-loaded` folder. If you downloaded
a ZIP, extract it first and open the extracted folder (GitHub names it
`lockheed-and-loaded-main`).

**First setup**

```powershell
py -3 --version
cd .\project
Test-Path .\requirements.txt
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

`Test-Path` should return `True`. If it returns `False`, find the `project`
directory that contains `app.py` and `requirements.txt`, then continue there.
Use the virtual environment's Python directly so PowerShell activation and
script execution policy are irrelevant.

**Start the game**

```powershell
.\.venv\Scripts\python.exe -m flask --app app run --host 127.0.0.1 --port 5050
```

Keep that terminal open and visit [http://127.0.0.1:5050/](http://127.0.0.1:5050/).
Tick the acknowledgement, select **Start the game**, and open a challenge.
Press **Ctrl+C** to stop the server. Next time, open PowerShell in `project/` and
run only the start command.

**Run the tests**

Open a second PowerShell window in `project/` and run:

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q
```

If you see `No module named flask` or `No module named pytest`, repeat the
dependency installation with the virtual environment's Python. If `py` is
missing, check the Python installation or use `python --version`; if that is
Python 3.11 or newer, use `python -m venv .venv` instead. If port 5050 is in
use, start with `--port 5051` and open [http://127.0.0.1:5051/](http://127.0.0.1:5051/).

### macOS / Linux

From the repository folder, run:

```bash
cd project
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m flask --app app run --host 127.0.0.1 --port 5050
```

Open [http://127.0.0.1:5050/](http://127.0.0.1:5050/). In a second terminal in
`project/`, run `.venv/bin/python -m pytest tests -q` to run the tests.

### Preview modes and HTTPS

The normal URL uses the real scoring API. Add `?mode=demo` to use the labelled
sample data. Restarting the Flask server clears active runs, so start a fresh
game afterwards.

For local HTTPS testing with a trusted development certificate, supply its
paths to Flask with `--cert <certificate-file> --key <key-file>` and open the
matching HTTPS URL. A deployed site needs a trusted certificate and a
production server.

See [the project README](project/README.md) for architecture and more test commands.
