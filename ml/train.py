"""Offline ALS trainer for the library recommender.

Consumes the training JSON shape exported by server/ml-training-data.js:
    patrons: [{id, code}]
    books:   [{id, author, genre, title}]
    loans:   [{patronId, bookId, checkoutAt}]

Writes a versioned artifact keyed by the original patron/book ids. The
``synthetic`` flag marks demo-trained artifacts so the Node loader refuses to
use fabricated ids in production. Training is an offline step only: production
never starts Python or imports this module.
"""

import argparse
import json
import os
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from implicit.als import AlternatingLeastSquares
from scipy.sparse import csr_matrix
from threadpoolctl import threadpool_limits

ARTIFACT_VERSION = 1
DEFAULT_FACTORS = 32
REGULARIZATION = 0.1
ITERATIONS = 15
# Fixed seed and CPU backend keep repeated offline trainings reproducible.
RANDOM_STATE = 42

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_INPUT_PATH = BASE_DIR / "data" / "training.json"
DEFAULT_ARTIFACT_PATH = BASE_DIR.parent / "server" / "ml" / "artifacts" / "model.json"


def train(data, factors=DEFAULT_FACTORS, synthetic=False):
    """Fit ALS on loan counts and return the artifact dict (no I/O).

    ``synthetic`` is carried into the artifact so demo-trained models can be
    rejected by the production loader regardless of their filename.
    """
    patrons = data.get("patrons", [])
    books = data.get("books", [])
    user_ids = sorted({p["id"] for p in patrons})
    item_ids = sorted({b["id"] for b in books})
    user_index = {user_id: i for i, user_id in enumerate(user_ids)}
    item_index = {item_id: i for i, item_id in enumerate(item_ids)}

    # One CSR cell per (patron, book) pair; the value is the loan count, i.e.
    # the implicit-feedback confidence. Loans with unknown ids are ignored so
    # the matrix always matches userIds/itemIds exactly.
    counts = Counter()
    for loan in data.get("loans", []):
        u = user_index.get(loan["patronId"])
        i = item_index.get(loan["bookId"])
        if u is not None and i is not None:
            counts[(u, i)] += 1

    shape = (len(user_ids), len(item_ids))
    if counts:
        rows, cols = zip(*counts)
        matrix = csr_matrix(
            ([float(n) for n in counts.values()], (rows, cols)),
            shape=shape,
            dtype=np.float32,
        )
    else:
        matrix = csr_matrix(shape, dtype=np.float32)

    if user_ids and item_ids:
        # implicit recommends capping BLAS threads to avoid oversubscription;
        # its config check runs in the constructor as well as during fit.
        with threadpool_limits(limits=1, user_api="blas"):
            model = AlternatingLeastSquares(
                factors=factors,
                regularization=REGULARIZATION,
                iterations=ITERATIONS,
                random_state=RANDOM_STATE,
                use_gpu=False,
            )
            model.fit(matrix, show_progress=False)
        user_vectors = [[float(x) for x in row] for row in model.user_factors]
        item_vectors = [[float(x) for x in row] for row in model.item_factors]
    else:
        user_vectors = [[] for _ in user_ids]
        item_vectors = [[] for _ in item_ids]

    book_by_id = {b["id"]: b for b in books}
    metadata = {
        str(book_id): {
            "title": book_by_id.get(book_id, {}).get("title", ""),
            "author": book_by_id.get(book_id, {}).get("author", ""),
            "genre": book_by_id.get(book_id, {}).get("genre", ""),
        }
        for book_id in item_ids
    }

    # Loan totals per book, including loans from patrons not in the matrix
    # (popularity is an item-level signal, independent of the fitted factors).
    popularity = {str(book_id): 0 for book_id in item_ids}
    for loan in data.get("loans", []):
        book_id = loan["bookId"]
        if book_id in item_index:
            key = str(book_id)
            popularity[key] += 1

    return {
        "version": ARTIFACT_VERSION,
        "synthetic": bool(synthetic),
        "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "factors": int(factors),
        "userIds": user_ids,
        "itemIds": item_ids,
        "userVectors": user_vectors,
        "itemVectors": item_vectors,
        "metadata": metadata,
        "popularity": popularity,
    }


def write_artifact(model, path=DEFAULT_ARTIFACT_PATH):
    """Write JSON to a temp file in the target directory, then os.replace it."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(model, handle, indent=2, ensure_ascii=False)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, path)
    except BaseException:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
        raise
    return path


def main(argv=None):
    parser = argparse.ArgumentParser(description="Train an ALS recommender artifact from loan data.")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT_PATH,
                        help="training JSON (default: ml/data/training.json)")
    parser.add_argument("--output", type=Path, default=DEFAULT_ARTIFACT_PATH,
                        help="artifact destination (default: server/ml/artifacts/model.json)")
    parser.add_argument("--factors", type=int, default=DEFAULT_FACTORS,
                        help="latent factor count (default: 32)")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--synthetic", dest="synthetic", action="store_true", default=None,
                        help="label the artifact synthetic (production loader rejects it)")
    source.add_argument("--real", dest="synthetic", action="store_false",
                        help="label the artifact real-trained (overrides demo filename detection)")
    args = parser.parse_args(argv)

    synthetic = args.synthetic if args.synthetic is not None else args.input.name == "demo-loans.json"
    data = json.loads(args.input.read_text(encoding="utf-8"))
    model = train(data, factors=args.factors, synthetic=synthetic)
    path = write_artifact(model, args.output)
    print(
        f"Wrote {path}: {len(model['userIds'])} users, {len(model['itemIds'])} items, "
        f"factors={model['factors']}"
    )
    if model["synthetic"]:
        print("NOTE: synthetic demo data - pipeline verification only, not thesis results. "
              "The production server will ignore this artifact and use baseline recommendations.")
    return model


if __name__ == "__main__":
    main()
