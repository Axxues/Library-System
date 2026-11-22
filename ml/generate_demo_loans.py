"""Deterministic synthetic loan fixture generator.

For pipeline verification only: every patron, title and loan below is fabricated.
The generated metrics must never be presented as thesis results.

Record shapes mirror ml/data/training.json from the Task 1 exporter so the same
trainer can consume either file:
    patrons: [{id, code}]
    books:   [{id, author, genre, title}]
    loans:   [{patronId, bookId, checkoutAt}]
"""

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

PATRON_COUNT = 30
BOOK_COUNT = 40
LOAN_COUNT = 600

DEFAULT_OUTPUT_PATH = Path(__file__).resolve().parent / "data" / "demo-loans.json"

# Fabricated catalog. Two genres have two authors each so that both author-level
# and genre-level affinity can be learned from the generated loans.
CATALOG = (
    ("Mara Velez", "Fiction", (
        "The Amber Compass", "Letters from the Quiet Coast", "A Map of Small Hours",
        "The Orchard at Dusk", "Winter Letters",
    )),
    ("Hana Okoro", "Fiction", (
        "River of Names", "The Glass Market", "Every Borrowed Morning",
        "Songs for Late Autumn", "The Last Ferry",
    )),
    ("Ivo Kent", "Sci-Fi", (
        "Orbit of Ash", "The Silent Relay", "Cold Light Rising",
        "Signal from Kepler", "Beyond the Tenth Moon",
    )),
    ("Dorian Vale", "Sci-Fi", (
        "The Long Descent", "Neon Rain", "Archives of Tomorrow",
        "A City Made of Static", "The Ninth Continent",
    )),
    ("Elian Frost", "Fantasy", (
        "The Hollow Crown", "Beneath the Elder Oak", "A Blade of Morning",
        "The Lantern Keepers", "Where Dragons Sleep",
    )),
    ("Rosa Fairwind", "Fantasy", (
        "The Paper Kingdom", "Moonlit Crossing", "The Twinwood Gate",
        "Ashes of Aeldor", "The Starbound Inn",
    )),
    ("Tomas Reyes", "Technology", (
        "Practical Networks", "The Clean Refactor", "Systems at Scale",
        "Debugging the Machine", "Designing for Change",
    )),
    ("Nadia Sable", "Mystery", (
        "The Vanishing Ledger", "Three Keys at Midnight", "A Room Without Windows",
        "The Silent Witness", "Footprints in the Rain",
    )),
)

# Fixed origin: timestamps depend only on the seed, never on the wall clock.
FIRST_CHECKOUT = datetime(2025, 1, 6, 9, 0, 0, tzinfo=timezone.utc)


def _build_books():
    books = []
    for author, genre, titles in CATALOG:
        for title in titles:
            books.append({
                "id": len(books) + 1,
                "author": author,
                "genre": genre,
                "title": title,
            })
    if len(books) != BOOK_COUNT:
        raise RuntimeError(f"catalog defines {len(books)} books, expected {BOOK_COUNT}")
    return books


def generate(seed=42, *, write=True):
    """Return a synthetic dataset and, by default, write demo-loans.json.

    Pass ``write=False`` for a side-effect-free call. All randomness comes from
    a local Random instance, so a given seed always produces the same data,
    independent of global RNG state or the current date.
    """
    rng = random.Random(seed)
    books = _build_books()
    authors = sorted({book["author"] for book in books})
    author_genre = {author: genre for author, genre, _ in CATALOG}

    # Patrons carry no real names: just a numeric id and an app-style code.
    patrons = [
        {"id": i, "code": f"P-{i:04d}"}
        for i in range(1, PATRON_COUNT + 1)
    ]

    by_author = {}
    by_genre = {}
    for book in books:
        by_author.setdefault(book["author"], []).append(book)
        by_genre.setdefault(book["genre"], []).append(book)

    # Each patron favours one author (and therefore genre); a secondary author
    # adds some overlap. Most loans stay in the affinity group, the rest explore.
    affinities = {}
    for patron in patrons:
        affinities[patron["id"]] = (
            authors[rng.randrange(len(authors))],
            authors[rng.randrange(len(authors))],
        )

    moment = FIRST_CHECKOUT
    loans = []
    for _ in range(LOAN_COUNT):
        patron = patrons[rng.randrange(PATRON_COUNT)]
        primary, secondary = affinities[patron["id"]]
        roll = rng.random()
        if roll < 0.55:
            pool = by_author[primary]
        elif roll < 0.80:
            pool = by_genre[author_genre[primary]]
        elif roll < 0.92:
            pool = by_author[secondary]
        else:
            pool = books
        book = pool[rng.randrange(len(pool))]

        # Strictly increasing, ISO 8601 UTC with milliseconds, matching the
        # checkoutAt strings exported from MariaDB by Task 1.
        moment += timedelta(hours=rng.randint(1, 6))
        loans.append({
            "patronId": patron["id"],
            "bookId": book["id"],
            "checkoutAt": moment.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        })

    data = {"patrons": patrons, "books": books, "loans": loans}
    if write:
        DEFAULT_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        DEFAULT_OUTPUT_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return data


def main():
    data = generate()
    print(
        f"Wrote {DEFAULT_OUTPUT_PATH}: "
        f"{len(data['patrons'])} patrons, {len(data['books'])} books, "
        f"{len(data['loans'])} loans"
    )


if __name__ == "__main__":
    main()
