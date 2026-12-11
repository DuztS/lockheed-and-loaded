# First development work plan

Historical Release 1 plan. The scope below records the original development target, not the current six-scenario game.

Deliver one scenario from browser start through a submitted choice to Flask feedback and a server-controlled score. This repository setup supplies placeholders and planning only; implementation and acceptance remain outstanding.

## Responsibilities and planned branches

| Owner | Responsibility | Planned branch | Handover |
| --- | --- | --- | --- |
| Will | Repository, scope control, integration tracking and evidence checks | Current integration branch (`main`) | Confirm structure, owners, integrated version and evidence completeness. |
| Kailah | Flask backend and server-controlled scoring | `feature/backend-api` | Page route, start and answer APIs, in-memory run state, validation and duplicate protection. |
| Aryan | Browser journey and API connection | `feature/frontend-flow` | Start, scenario, choice, feedback and completion views connected with `fetch`. |
| Xu | Integration and functional testing | `test/feature-flow` | Four agreed tests and a working browser/API journey, with results recorded. |
| Ahssan | Scenario and feedback interface styling | `feature/feedback-style` | Readable layout, buttons and outcome states that do not rely on colour alone. |
| Cristian | Security test inputs and evidence | `test/security-inputs` | Request/response evidence for false scores, invalid options, repeats, missing tokens and script-like input. |

These are planned branches; setup does not create them or change remote settings. Start each workstream from the agreed local integration version when implementation begins.

## Build and integration order

1. Will checks the skeleton, scope and ownership with the team.
2. Kailah implements Flask and `/api/start`, shares a sample response with Aryan and Xu, then implements `/api/answer` with server validation and scoring.
3. Aryan builds the browser flow with temporary mock JSON, then replaces it with Flask requests. Ahssan styles the agreed elements once their names are stable.
4. Xu writes valid-answer, invalid-option, duplicate-answer and false-score tests. Cristian prepares the corresponding manipulation inputs, plus missing-token and script-like cases.
5. Xu integrates the browser and API with Kailah and Aryan, records failures, and reruns the four tests after fixes.
6. Cristian captures security request/response evidence; Kailah fixes backend issues and Xu retests affected behaviour.
7. Will checks the full browser journey, evidence and acceptance checklist, records unfinished work, and identifies the tested version before the team freezes scope.

## Shared implementation agreement

- Use only the `it-reset-01` scenario from the development plan: three choices, one answer per run and a completion state.
- `/api/start` returns a run identifier and public scenario data, without revealing scores or outcomes.
- `/api/answer` validates `run_id`, `scenario_id` and `option_id`, then returns feedback and the score determined by Flask.
- Keep state in server memory. Reject an invalid option with HTTP 400 and a clear error; reject a second answer with HTTP 409. Neither request may change the score.
- Ignore or reject a client-supplied score. The server remains authoritative.
- Agree response fields with frontend and test owners before integration; keep errors readable and consistent.

## Evidence and scope control

Xu records automated test output. Cristian records relevant requests and responses. Aryan and Ahssan help capture the browser journey and feedback screen. Will checks that each evidence item identifies its check, tester, tested version, expected result and actual result. Record the original failure, change and retest where a fix is needed; do not overwrite the failure evidence.

Keep local evidence in a team-agreed location and record its reference in the checklist when checks are performed. Review evidence for real credentials or other secrets before adding it to Git. Record the commit ID once a tested version is committed; until then, identify it as an uncommitted working tree.

Stop after the single journey and four acceptance tests pass on the integrated version and another team member can run it using the README. Do not add SQLite, accounts, passwords, a leaderboard, an admin interface, deployment configuration, extra scenarios or advanced animation.
