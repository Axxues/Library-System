"""Offline evaluation for the library recommender.

Splits the exported loan data chronologically (global 80/20 by checkoutAt),
fits ALS on the training slice with the same ``train()`` used to build the
production artifact, and ranks top-10 recommendations for every patron that
has held-out loans. Two relevance rules are scored:

* strict   - the recommended book is in that patron's held-out loans;
* thesis   - strict, or the book shares the author or genre of any book in
             the patron's training history (the metadata-based definition
             used by the thesis-side recommender discussion).

Precision@K, Recall@K and MRR@K are averaged per patron for K = 3/5/10. A
popularity ranker and a metadata-affinity heuristic ranker act as baselines,
and scipy's paired t-test compares the ML per-patron scores with each baseline.

This module is an offline research tool: production scoring is done in Node
(server/ml-recommender.js) and never starts Python. Synthetic demo data is
pipeline verification only - the printed report says so explicitly.
"""

import argparse
import json
import math
from pathlib import Path

from scipy.stats import ttest_rel

from train import train

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_INPUT_PATH = BASE_DIR / "data" / "training.json"

K_VALUES = (3, 5, 10)
RULES = ("strict", "thesis")
METRICS = ("precision", "recall", "mrr")
BASELINES = ("popularity", "heuristic")
SPLIT_RATIO = 0.8
TOP_N = 10

# Weights mirror server/ml/recommender.js (author +3, genre +2, popularity
# capped at 5 and scaled by 0.5) so the heuristic is the preserved baseline
# scoring rule, re-centred on the patron's own training history.
HEURISTIC_AUTHOR_WEIGHT = 3.0
HEURISTIC_GENRE_WEIGHT = 2.0
HEURISTIC_POP_WEIGHT = 0.5
HEURISTIC_POP_CAP = 5


def split_temporal(loans, ratio=SPLIT_RATIO):
    """Sort loans by checkoutAt and cut at round(n * ratio) -> (train, test).

    Sorting the ISO-8601 strings directly is correct because the exporter and
    the demo generator both emit fixed-width UTC timestamps. Python's sort is
    stable, so loans sharing a timestamp keep their original relative order.
    """
    ordered = sorted(loans, key=lambda loan: loan["checkoutAt"])
    cut = round(len(ordered) * ratio)
    return ordered[:cut], ordered[cut:]


def _index_map(ids):
    """Map both the raw id and its string form to a position, like the scorer."""
    return {value: i for i, value in enumerate(ids)} | {
        str(value): i for i, value in enumerate(ids)
    }


def _id_key(value):
    """Deterministic tie-break key that orders numeric ids numerically."""
    try:
        return (0, float(value))
    except (TypeError, ValueError):
        return (1, str(value))


def _popularity_score(book_id, model):
    pops = model.get("popularity", {})
    raw = pops.get(book_id, pops.get(str(book_id), 0))
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return 0.0
    return value if math.isfinite(value) else 0.0


def _rank_popularity(candidates, model):
    return sorted(
        candidates,
        key=lambda b: (-_popularity_score(b, model), _id_key(b)),
    )[:TOP_N]


def _rank_ml(candidates, model, index, user_key):
    """Dot-product ranking from the ALS artifact; cold start falls back to pop."""
    user_index, item_index = index
    ui = user_index.get(user_key, user_index.get(str(user_key), -1))
    if ui < 0:
        return _rank_popularity(candidates, model)
    user_vector = model["userVectors"][ui]
    if not user_vector:
        return _rank_popularity(candidates, model)

    scored = []
    for book_id in candidates:
        ii = item_index.get(book_id, item_index.get(str(book_id), -1))
        item_vector = model["itemVectors"][ii] if ii >= 0 else []
        score = sum(x * y for x, y in zip(user_vector, item_vector))
        scored.append((book_id, score))
    scored.sort(key=lambda row: (-row[1], _id_key(row[0])))
    return [book_id for book_id, _ in scored[:TOP_N]]


def _rank_heuristic(candidates, history_books, model, meta_by_id):
    authors = {b.get("author") for b in history_books if b.get("author") is not None}
    genres = {b.get("genre") for b in history_books if b.get("genre") is not None}

    def score(book_id):
        meta = meta_by_id.get(str(book_id), {})
        value = 0.0
        if meta.get("author") is not None and meta["author"] in authors:
            value += HEURISTIC_AUTHOR_WEIGHT
        if meta.get("genre") is not None and meta["genre"] in genres:
            value += HEURISTIC_GENRE_WEIGHT
        pop = min(_popularity_score(book_id, model), HEURISTIC_POP_CAP)
        return value + HEURISTIC_POP_WEIGHT * pop

    return sorted(candidates, key=lambda b: (-score(b), _id_key(b)))[:TOP_N]


def _session_metrics(ranking, relevant, k_values):
    """Precision, recall and MRR at each K for one patron/session."""
    out = {}
    for k in k_values:
        hits = [1 if book_id in relevant else 0 for book_id in ranking[:k]]
        found = sum(hits)
        mrr = 0.0
        for position, hit in enumerate(hits, start=1):
            if hit:
                mrr = 1.0 / position
                break
        out[k] = {
            "precision": found / k,
            "recall": found / len(relevant) if relevant else 0.0,
            "mrr": mrr,
        }
    return out


def _aggregate(sessions, k_values):
    """Mean each metric across patron sessions; empty inputs score zero."""
    result = {metric: {k: 0.0 for k in k_values} for metric in METRICS}
    if not sessions:
        return result
    for session in sessions:
        for k in k_values:
            for metric in METRICS:
                result[metric][k] += session[k][metric]
    for metric in METRICS:
        for k in k_values:
            result[metric][k] /= len(sessions)
    return result


def _paired_ttest(ml_sessions, baseline_sessions, k_values):
    """scipy paired t-test p-values of ML minus baseline, per metric and K."""
    result = {metric: {} for metric in METRICS}
    for metric in METRICS:
        for k in k_values:
            ml = [session[k][metric] for session in ml_sessions]
            base = [session[k][metric] for session in baseline_sessions]
            if len(ml) < 2:
                # ttest_rel is undefined with a single paired observation.
                p_value = float("nan")
            elif ml == base:
                # Exactly equal scores give a degenerate (nan) t statistic;
                # there is no evidence of a difference, so report p = 1.
                p_value = 1.0
            else:
                p_value = float(ttest_rel(ml, base).pvalue)
                if math.isnan(p_value):
                    p_value = 1.0
            result[metric][k] = p_value
    return result


def evaluate(data, ratio=SPLIT_RATIO, *, synthetic=False, source=None, verbose=False):
    """Run the offline evaluation and return the nested metrics dictionary.

    ``report[rule][metric][k]`` are the ML scores (the shape the tests use);
    baselines, paired p-values and split metadata live under additional keys.
    Printing is opt-in; the CLI enables it unless ``--quiet`` is passed.
    """
    loans = data.get("loans", [])
    train_loans, test_loans = split_temporal(loans, ratio)

    model = train({**data, "loans": train_loans})
    index = (_index_map(model["userIds"]), _index_map(model["itemIds"]))
    books = data.get("books", [])
    meta_by_id = {str(book["id"]): book for book in books}

    held_out_by_patron = {}
    for loan in test_loans:
        held_out_by_patron.setdefault(loan["patronId"], []).append(loan["bookId"])
    history_by_patron = {}
    for loan in train_loans:
        history_by_patron.setdefault(loan["patronId"], []).append(loan["bookId"])

    sessions = sorted(held_out_by_patron, key=_id_key)
    records = {
        "ml": {rule: [] for rule in RULES},
        **{baseline: {rule: [] for rule in RULES} for baseline in BASELINES},
    }

    for patron_id in sessions:
        history_ids = history_by_patron.get(patron_id, [])
        held_out_ids = held_out_by_patron[patron_id]
        item_ids = model["itemIds"]
        history_keys = {str(book_id) for book_id in history_ids}
        held_out_keys = {str(book_id) for book_id in held_out_ids}

        candidates = [bid for bid in item_ids if str(bid) not in history_keys]
        held_out = {bid for bid in item_ids if str(bid) in held_out_keys}

        history_books = [
            meta_by_id[str(book_id)] for book_id in history_ids if str(book_id) in meta_by_id
        ]
        thesis = set(held_out)
        for history_book in history_books:
            author = history_book.get("author")
            genre = history_book.get("genre")
            for book_id in item_ids:
                meta = meta_by_id.get(str(book_id), {})
                same_author = author is not None and meta.get("author") == author
                same_genre = genre is not None and meta.get("genre") == genre
                if same_author or same_genre:
                    thesis.add(book_id)
        relevant = {"strict": held_out, "thesis": thesis}

        rankings = {
            "ml": _rank_ml(candidates, model, index, patron_id),
            "popularity": _rank_popularity(candidates, model),
            "heuristic": _rank_heuristic(candidates, history_books, model, meta_by_id),
        }
        for ranker, ranking in rankings.items():
            for rule in RULES:
                records[ranker][rule].append(
                    _session_metrics(ranking, relevant[rule], K_VALUES)
                )

    report = {
        rule: _aggregate(records["ml"][rule], K_VALUES) for rule in RULES
    }
    report["baselines"] = {
        baseline: {
            rule: _aggregate(records[baseline][rule], K_VALUES) for rule in RULES
        }
        for baseline in BASELINES
    }
    report["ttest"] = {
        rule: {
            baseline: _paired_ttest(
                records["ml"][rule], records[baseline][rule], K_VALUES
            )
            for baseline in BASELINES
        }
        for rule in RULES
    }
    report["meta"] = {
        "source": source,
        "synthetic": bool(synthetic),
        "ratio": ratio,
        "total_loans": len(loans),
        "train_loans": len(train_loans),
        "test_loans": len(test_loans),
        "sessions": len(sessions),
    }
    if verbose:
        print_report(report)
    return report


def print_report(report):
    """Print the labeled evaluation table, including the synthetic banner."""
    meta = report["meta"]
    width = 76
    print("=" * width)
    if meta["synthetic"]:
        # ASCII hyphen keeps the banner legible on cp1252/CI consoles.
        print("  SYNTHETIC DATA - NOT THESIS RESULTS (pipeline verification only)")
        print("=" * width)
    print("  OFFLINE RECOMMENDER EVALUATION")
    print("=" * width)
    print(f"  source        : {meta['source'] or '(in-memory data)'}")
    print(f"  split         : {meta['train_loans']} train / {meta['test_loans']} test loans "
          f"(chronological {meta['ratio']:.0%})")
    print(f"  test sessions : {meta['sessions']} patrons with held-out loans")
    print(f"  rankers       : ml (ALS), popularity, heuristic (metadata affinity)")
    print()
    for rule in RULES:
        print(f"[{rule.upper()} RELEVANCE]")
        header = f"  {'ranker':<12}{'metric':<10}" + "".join(f"@{k:<9}" for k in K_VALUES)
        print(header)
        blocks = [("ml", report[rule])] + [
            (name, report["baselines"][name][rule]) for name in BASELINES
        ]
        for name, block in blocks:
            for metric in METRICS:
                cells = "".join(f"{block[metric][k]:<9.4f}" for k in K_VALUES)
                print(f"  {name:<12}{metric:<10}{cells}")
        print("  paired t-test p-value (ML vs baseline, per patron):")
        for baseline in BASELINES:
            for metric in METRICS:
                values = report["ttest"][rule][baseline][metric]
                cells = "".join(f"{values[k]:<11.3g}" for k in K_VALUES)
                print(f"    {baseline:<12}{metric:<10}{cells}")
        print()
    print("=" * width)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Evaluate the offline recommender (metrics are illustrative)."
    )
    parser.add_argument(
        "--input", type=Path, default=DEFAULT_INPUT_PATH,
        help="loan JSON (default: ml/data/training.json)",
    )
    parser.add_argument(
        "--ratio", type=float, default=SPLIT_RATIO,
        help="chronological train fraction (default: 0.8)",
    )
    source = parser.add_mutually_exclusive_group()
    source.add_argument(
        "--synthetic", dest="synthetic", action="store_true", default=None,
        help="print the synthetic-data banner (default: infer from the input)",
    )
    source.add_argument(
        "--real", dest="synthetic", action="store_false",
        help="suppress the synthetic-data banner (overrides filename inference)",
    )
    parser.add_argument(
        "--quiet", action="store_true",
        help="do not print the report (evaluate() always returns it)",
    )
    args = parser.parse_args(argv)
    data = json.loads(args.input.read_text(encoding="utf-8"))
    synthetic = args.synthetic if args.synthetic is not None else bool(
        data.get("synthetic", args.input.name == "demo-loans.json")
    )
    return evaluate(
        data,
        ratio=args.ratio,
        synthetic=synthetic,
        source=args.input.name,
        verbose=not args.quiet,
    )


if __name__ == "__main__":
    main()
