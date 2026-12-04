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
        # Append newly approved rounds to an existing local database without replacing its entries.
        connection.executemany("""
            INSERT INTO scenarios (scenario_id, position, public_data, answers, report_feedback)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(scenario_id) DO NOTHING
        """, [
            (entry["scenario"]["id"], position, json.dumps(entry["scenario"]),
             json.dumps(entry["answers"]), entry.get("report_feedback"))
            for position, entry in enumerate(approved, start=1)
        ])
        rows = connection.execute("""
            SELECT public_data, answers, report_feedback FROM scenarios ORDER BY position
        """).fetchall()

    return [
        {"scenario": json.loads(public), "answers": json.loads(answers), "report_feedback": report}
        for public, answers, report in rows
    ]
