import json
import random
import unittest
from collections import Counter
from datetime import datetime

from generate_demo_loans import DEFAULT_OUTPUT_PATH, generate


class DemoLoansTest(unittest.TestCase):
    def test_shape_and_determinism(self):
        a = generate(seed=42)
        b = generate(seed=42)
        self.assertEqual(a, b)
        self.assertEqual(len(a['patrons']), 30)
        self.assertEqual(len(a['books']), 40)
        self.assertEqual(len(a['loans']), 600)
        self.assertTrue(all('author' in x and 'genre' in x for x in a['books']))

    def test_record_shapes_and_ids(self):
        data = generate(seed=42, write=False)
        self.assertEqual(set(data), {'patrons', 'books', 'loans'})
        self.assertTrue(all(set(p) == {'id', 'code'} for p in data['patrons']))
        self.assertTrue(all(set(b) == {'id', 'author', 'genre', 'title'} for b in data['books']))
        self.assertTrue(all(set(l) == {'patronId', 'bookId', 'checkoutAt'} for l in data['loans']))
        self.assertEqual([p['id'] for p in data['patrons']], list(range(1, 31)))
        self.assertEqual([b['id'] for b in data['books']], list(range(1, 41)))
        self.assertEqual(len({p['code'] for p in data['patrons']}), 30)
        self.assertEqual(len({b['title'] for b in data['books']}), 40)
        self.assertTrue(all(1 <= l['patronId'] <= 30 for l in data['loans']))
        self.assertTrue(all(1 <= l['bookId'] <= 40 for l in data['loans']))

    def test_no_real_patron_names(self):
        patrons = generate(seed=42, write=False)['patrons']
        self.assertTrue(all(set(p) == {'id', 'code'} for p in patrons))
        self.assertTrue(all(p['code'].startswith('P-') for p in patrons))

    def test_checkout_at_is_strictly_increasing_iso_utc(self):
        stamps = [loan['checkoutAt'] for loan in generate(seed=42, write=False)['loans']]
        parsed = [datetime.fromisoformat(s.replace('Z', '+00:00')) for s in stamps]
        self.assertTrue(all(x < y for x, y in zip(parsed, parsed[1:])))
        self.assertTrue(all(s.endswith('.000Z') for s in stamps))

    def test_loans_show_author_genre_affinity(self):
        data = generate(seed=42, write=False)
        genre_by_id = {b['id']: b['genre'] for b in data['books']}
        by_patron = {}
        for loan in data['loans']:
            by_patron.setdefault(loan['patronId'], []).append(genre_by_id[loan['bookId']])
        for patron_id, genres in by_patron.items():
            dominant_share = max(Counter(genres).values()) / len(genres)
            self.assertGreaterEqual(dominant_share, 0.5, patron_id)
        self.assertEqual(len({b['author'] for b in data['books']}), 8)
        self.assertEqual(len({b['genre'] for b in data['books']}), 5)

    def test_seed_controls_output_and_global_rng_is_ignored(self):
        baseline = generate(seed=42, write=False)
        self.assertNotEqual(baseline, generate(seed=7, write=False))
        random.seed(999)
        random.random()
        self.assertEqual(baseline, generate(seed=42, write=False))

    def test_generate_writes_fixture(self):
        data = generate(seed=42)
        self.assertTrue(DEFAULT_OUTPUT_PATH.exists())
        self.assertEqual(json.loads(DEFAULT_OUTPUT_PATH.read_text(encoding='utf-8')), data)


if __name__ == '__main__': unittest.main()
