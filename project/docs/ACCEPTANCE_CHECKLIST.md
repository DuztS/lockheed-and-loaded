# First target acceptance checklist

Historical Release 1 checklist, kept as planning evidence from the start of development. It has been superseded: these checks were carried out on frozen Release 1 (`2c8acfd`), and the results are recorded in the Log 3 test evidence (feature tests DEV-01 to DEV-10 and UI-01 to UI-12; security tests SEC-01 to SEC-10). Later results are in the [Release 2 feature defect record](RELEASE_2_FEATURE_DEFECTS.md) and the [Release 2 security testing record](RELEASE_2_SECURITY_TESTING.md).

## Setup and browser journey

- Another team member creates a virtual environment and installs dependencies using the README.
- The documented Flask command starts the implemented app and `/` opens the game in a browser.
- Starting the game obtains a new run and shows exactly one scenario: `it-reset-01`, Urgent account verification, with three choices.
- The start response contains the run identifier and public scenario data, without answer scores or outcomes.
- The user can select a choice and submit it to Flask through the browser.
- Flask returns feedback and the browser displays the outcome, consequence, three warning signs, next-time action and server score.
- Feedback is readable without relying on colour alone, and a completed run cannot award points again.

## Four required automated checks

Use Flask's test client in `tests/test_game.py`. Create a fresh run for each independent test; preserve the same run for the duplicate-answer check.

- **DEV-01 - Valid answer:** Start a run and submit option A with the returned run and scenario IDs. Expect HTTP 200, outcome `safe`, score `10` and complete feedback. Flask decides the score.
- **DEV-02 - Invalid option:** Submit option Z for a valid run. Expect HTTP 400, a clear error and no score change. Verify the rejected option has not consumed the run by submitting a valid answer afterwards.
- **DEV-03 - Duplicate answer:** Submit the same valid answer twice for one run. The first succeeds; the second returns HTTP 409. The score changes only once.
- **SEC-01 - False client score:** Include `score: 9999` in an otherwise valid answer request. Flask ignores the field or rejects the request. It must never return or store 9999 as the awarded score. If ignored, option A awards only 10; if rejected, no score changes and a subsequent valid request can still award only 10.

## Additional security evidence

- A missing or unknown run token is safely rejected without awarding points.
- Script-like input in request fields is rejected or safely handled, is not executed in the browser and cannot change the score.
- Options B and C, when checked in fresh runs, return their server-defined outcomes and scores: risky/4 and harmful/0.

## Integration and evidence sign-off

- Xu records output showing all four required automated checks pass on the integrated version.
- Cristian records the security inputs and corresponding responses with the tested version.
- Browser screenshots or equivalent evidence show start, scenario, submission and feedback.
- Any failure retains its original evidence, the fix reference and retest result.
- Will records outstanding issues and verifies that the tested version matches the evidence.
- Scope remains limited: no SQLite, accounts, passwords, leaderboard, admin interface, deployment configuration or additional scenarios.
- Will confirms the stop criteria and the team freezes the first target before adding features.
