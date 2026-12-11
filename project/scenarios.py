"""Load the ordered, approved scenario catalogue from SQLite."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3


SEED = Path(__file__).parent / "data" / "approved_scenarios.json"


def load_catalogue(database):
    with closing(sqlite3.connect(database)) as connection, connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS scenarios (
                scenario_id TEXT PRIMARY KEY,
                position INTEGER NOT NULL UNIQUE,
                public_data TEXT NOT NULL,
                answers TEXT NOT NULL,
                report_feedback TEXT
            )
        """)
        approved = json.loads(SEED.read_text(encoding="utf-8"))
        # Append newly approved rounds without replacing their stored answers.
        connection.executemany("""
            INSERT INTO scenarios (scenario_id, position, public_data, answers, report_feedback)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(scenario_id) DO NOTHING
        """, [
            (entry["scenario"]["id"], position, json.dumps(entry["scenario"]),
             json.dumps(entry["answers"]), entry.get("report_feedback"))
            for position, entry in enumerate(approved, start=1)
        ])
        # Refresh approved presentation copy on existing databases too. Do not change
        # the scenario IDs, choices, scoring rules or other stored fields.
        approved_copy = {entry["scenario"]["id"]: entry["scenario"] for entry in approved}
        for scenario_id, public in connection.execute(
            "SELECT scenario_id, public_data FROM scenarios"
        ).fetchall():
            if scenario_id not in approved_copy:
                continue
            stored = json.loads(public)
            updated = {**stored, **{
                key: approved_copy[scenario_id][key] for key in ("title", "introduction")
                if key in approved_copy[scenario_id]
            }}
            if updated != stored:
                connection.execute(
                    "UPDATE scenarios SET public_data = ? WHERE scenario_id = ?",
                    (json.dumps(updated), scenario_id),
                )

        rows = connection.execute("""
            SELECT public_data, answers, report_feedback FROM scenarios ORDER BY position
        """).fetchall()

    return [
        {"scenario": json.loads(public), "answers": json.loads(answers), "report_feedback": report}
        for public, answers, report in rows
    ]
