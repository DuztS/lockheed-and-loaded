# CoreSense Release 2 security testing

This record covers three checks from the Log 3 security testing plan. The results below are from a local run against the Release 2 working tree based on commit `87dba06`. The changes were then committed as `9fa1139` (the same patch also exists as `c753428` on a separate history line), which is the commit cited in the Log 3 report. They describe automated checks against the Flask app and do not constitute a deployment or browser test.

## What changed

| ID | Feature | Release 2 change |
| --- | --- | --- |
| SEC-07 | Request limits | Flask reads and limits the body of every `/api/` request to **4,096 bytes**, including routes that do not parse JSON. Excess bodies receive a readable JSON **413** response. `POST /api/start` accepts **12 starts per client address in a rolling 60-second window**. A further start receives **429** and a `Retry-After` header. Other game actions are outside the start rate limit. |
| SEC-03 | One scored answer per challenge | Extended the Release 1 duplicate-answer check to the six-challenge flow. A player can switch challenges and review an earlier answer, but another submission for the same challenge in the same run receives **409**. Flask keeps the original answer and score. |
| SEC-10 | Anonymous runs and inactivity expiry | Added checks for the existing **30-minute idle timeout**, immediate removal on Leave, and a fresh run starting at zero. Run IDs, choices and scores remain in process memory for the session. Scenario content lives in SQLite. The app does not require an account or player name. |

## Test evidence

| Check | Setup and action | Observed result |
| --- | --- | --- |
| SEC-07a | Start a run and submit an answer body over the byte limit. Read progress, then submit the same answer with a normal body. | Oversized answer **413** with a JSON error and `Cache-Control: no-store`. Progress was unchanged. Normal answer **200**, worth **10 points**. |
| SEC-07b | Submit 4,097 bytes and then exactly 4,096 bytes to the start endpoint. | The first request received **413** and created neither a run nor a rate-limit entry. The second received **200**. |
| SEC-07c | Use a two-start test limit. Start at simulated times 100s and 110s. Request a third start at 110s. Then check the active run, a separate client address and the original address after the window. | Third start **429**, with `Retry-After: 50`. The active run remained accessible. The separate address could start. The original address could start again at 160s. |
| SEC-03a | Complete challenge 2 for **10** and challenge 4 for **4**, then reopen challenge 2 and try to answer again. | Review showed the original feedback. The duplicate received **409**. Only challenges 2 and 4 were marked complete, and the total stayed at **14/60**. |
| SEC-10a | Use a five-second test timeout. Score an answer, resume the run at four seconds, then revisit after five more idle seconds. Start a fresh run. | Active run **200** with its original **10 points**. Expired run **404** and removed from memory. Fresh run used a different ID and showed **0/60**, with **0 completed**. |
| SEC-10b | Leave an active run, then revisit its run state. | Leave returned **204** and removed the run immediately. The old run ID then returned **404**. |

## How to reproduce

From the repository's `project/` directory, using a Python environment with the project requirements installed:

```sh
python3 -m unittest discover -s tests -p "test_security_release2.py" -v
python3 -m unittest discover -s tests -p "test_frontend_pages.py" -v
node tests/frontend_flow_checks.mjs
```

On Windows, substitute `py -3` or the virtual environment's interpreter for `python3`. The security suite uses the Flask test client, a temporary SQLite database and a controlled clock. It does not start a network server, wait for real time to pass or use the normal scenario database.

Observed locally: **6/6 Release 2 security checks passed**, **6/6 frontend page checks passed**, and the Node controller checks passed. For a submission screenshot, capture the six security case names and the final `OK` from the first command.

## Scope and deployment notes

- Request sizing and start limits are configured in `app.py`. The limiter uses the client address Flask sees and does not read client-supplied forwarding headers. Addresses and recent start timestamps are kept in memory only for rate limiting. Old limiter entries are removed during later start requests.
- The rate limit is per Flask process. It does not provide a shared quota across workers. If CoreSense is deployed behind a proxy or across several workers, enforce a shared limit at that boundary and verify which address identifies each client there.
- A run becomes inaccessible at the inactivity limit. Expired run records are removed on later run activity, which checks the clock. There is no background cleanup job.
- SEC-10 here covers anonymous runs and expiry only. Leaderboard names, retention and display checks remain outside this release.
- This record does not assess hosted traffic, load capacity or TLS configuration.
