"""Shared-fixture check: evaluate.py's formulas must agree with the hand-computed
values that the Node validation tests also use."""
import json
import math
from pathlib import Path

import evaluate

FIXTURES = json.loads(
    (Path(__file__).resolve().parent.parent / "server" / "scripts" / "validation" / "fixtures" / "metrics.json")
    .read_text(encoding="utf-8")
)
KS = (3, 5, 10)


def test_session_metrics_match_fixtures():
    for s in FIXTURES["sessions"]:
        got = evaluate._session_metrics(s["ranking"], set(s["relevant"]), KS)
        for k in KS:
            for metric in ("precision", "recall", "mrr"):
                assert math.isclose(got[k][metric], s["expected"][str(k)][metric], abs_tol=1e-9), (s["name"], metric, k)


def test_aggregate_matches_fixtures():
    by_name = {s["name"]: s for s in FIXTURES["sessions"]}
    sessions = [evaluate._session_metrics(by_name[n]["ranking"], set(by_name[n]["relevant"]), KS)
                for n in FIXTURES["aggregate"]["names"]]
    agg = evaluate._aggregate(sessions, KS)
    for metric, per_k in FIXTURES["aggregate"]["expected"].items():
        for k, value in per_k.items():
            assert math.isclose(agg[metric][int(k)], value, abs_tol=1e-9), (metric, k)
