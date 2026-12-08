# CoreSense Release 2 feature defect fixes

These fixes follow up on the two open defects recorded against frozen Release 1 (`2c8acfd`). The changes were made in the Release 2 working tree.

| Defect | Release 1 behaviour | Release 2 fix and location | Retest status |
| --- | --- | --- | --- |
| D01 / UI-12 · Windows setup | A teammate needed help to launch the game and tests from the README. | The [root README](../../README.md#windows-powershell) now gives PowerShell commands from the repository folder, checks the Python version and working directory, and uses the virtual environment interpreter directly. It separates first-time setup, launching and testing, includes the exact local URL, and covers common errors. The default preview binds to loopback over HTTP, so local setup does not depend on accepting a temporary certificate. The [project README](../README.md#windows-setup) points to the same instructions. | **Documentation updated.** A second teammate still needs to run UI-12 on a fresh Windows setup without help. This was not verified on Windows. |
| D02 / UI-10 · Duplicate answer recovery | If the answer had already been recorded elsewhere, HTTP 409 left the player on a form that offered Retry confirmation. Each retry was rejected. | The scenario controller in [game.js](../static/js/game.js) treats HTTP 409 as a recorded answer, keeps submission locked and displays the recovery panel in [scenario.html](../templates/scenario.html). The panel offers **View feedback**, **Back to challenges**, and **Return to start**. View feedback uses the existing challenge selection API to reopen the original challenge by its ID. Temporary errors still allow a legitimate retry. | **Passed in the controller checks.** The mocked 409 locked the form, a second click made no extra submission, and View feedback displayed the original score. The Flask security check also verified that a duplicate leaves the score unchanged. |

## Retesting

- **D01 / UI-12:** On a Windows machine, extract a fresh copy of the repository or clone it. Ask a teammate to follow the root README without coaching. Record whether they can start the server, open a challenge in the browser, and run the test suite.
- **D02 / UI-10:** From `project/`, run `node tests/frontend_flow_checks.mjs` with Python and Flask available. The D02 check exercises the recovery screen with a mocked API. Run `python3 -m unittest discover -s tests -p "test_security_release2.py" -v` for the real Flask duplicate and score checks.

The controller checks, all six Flask security checks and all six frontend page checks passed locally. The Windows teammate retest remains open.
