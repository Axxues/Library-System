import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from train import ARTIFACT_VERSION, main, train, write_artifact


class TrainTest(unittest.TestCase):
    def test_artifact_schema(self):
        data = {'patrons':[{'id':1,'code':'P-0001'},{'id':2,'code':'P-0002'}],
                'books':[{'id':1,'title':'A','author':'X','genre':'G'},{'id':2,'title':'B','author':'X','genre':'G'}],
                'loans':[{'patronId':1,'bookId':1,'checkoutAt':'2026-01-01'},
                         {'patronId':2,'bookId':2,'checkoutAt':'2026-01-02'}]}
        m = train(data, factors=8)
        self.assertEqual(m['version'], 1)
        self.assertEqual(m['userIds'], [1,2])
        self.assertEqual(len(m['userVectors'][0]), 8)
        self.assertEqual(len(m['itemVectors'][0]), 8)
        self.assertIn('popularity', m)

    def test_exact_schema_keys_and_values(self):
        m = train(_sample(), factors=4)
        self.assertEqual(set(m), {
            'version', 'synthetic', 'trainedAt', 'factors', 'userIds', 'itemIds',
            'userVectors', 'itemVectors', 'metadata', 'popularity',
        })
        self.assertEqual(m['version'], ARTIFACT_VERSION)
        self.assertIs(m['synthetic'], False)
        self.assertEqual(m['factors'], 4)
        self.assertEqual(m['userIds'], [1, 2])
        self.assertEqual(m['itemIds'], [1, 2])
        self.assertEqual(len(m['userVectors']), 2)
        self.assertEqual(len(m['itemVectors']), 2)
        self.assertTrue(all(len(v) == 4 for v in m['userVectors'] + m['itemVectors']))
        self.assertTrue(all(isinstance(x, float) for v in m['userVectors'] for x in v))
        self.assertIsInstance(datetime.fromisoformat(m['trainedAt'].replace('Z', '+00:00')), datetime)

    def test_default_factor_count(self):
        self.assertEqual(len(train(_sample())['userVectors'][0]), 32)

    def test_metadata_and_popularity_use_original_ids(self):
        data = {
            'patrons': [{'id': 20, 'code': 'P-0020'}, {'id': 10, 'code': 'P-0010'}],
            'books': [{'id': 7, 'title': 'Seven', 'author': 'A', 'genre': 'G'},
                      {'id': 3, 'title': 'Three', 'author': 'B', 'genre': 'H'}],
            'loans': [{'patronId': 10, 'bookId': 7, 'checkoutAt': '2026-01-01'},
                      {'patronId': 10, 'bookId': 7, 'checkoutAt': '2026-01-02'},
                      {'patronId': 20, 'bookId': 3, 'checkoutAt': '2026-01-03'}],
        }
        m = train(data, factors=2)
        self.assertEqual(m['userIds'], [10, 20])
        self.assertEqual(m['itemIds'], [3, 7])
        self.assertEqual(m['metadata']['7'], {'title': 'Seven', 'author': 'A', 'genre': 'G'})
        self.assertEqual(m['metadata']['3'], {'title': 'Three', 'author': 'B', 'genre': 'H'})
        self.assertEqual(m['popularity'], {'3': 1, '7': 2})

    def test_unknown_ids_do_not_expand_artifact_schema(self):
        data = _sample()
        data['loans'].append({'patronId': 1, 'bookId': 999, 'checkoutAt': '2026-01-03'})
        data['loans'].append({'patronId': 999, 'bookId': 2, 'checkoutAt': '2026-01-04'})
        m = train(data, factors=2)
        self.assertEqual(m['itemIds'], [1, 2])
        self.assertEqual(m['metadata'].keys(), {'1', '2'})
        # Unknown ids never enter the schema; the loan from an unknown patron
        # still counts as popularity for the valid book.
        self.assertEqual(m['popularity'], {'1': 1, '2': 2})

    def test_reproducible_vectors(self):
        m1 = train(_sample(), factors=4)
        m2 = train(_sample(), factors=4)
        self.assertEqual(m1['userVectors'], m2['userVectors'])
        self.assertEqual(m1['itemVectors'], m2['itemVectors'])

    def test_empty_input(self):
        m = train({'patrons': [], 'books': [], 'loans': []}, factors=2)
        self.assertEqual(m['userIds'], [])
        self.assertEqual(m['itemIds'], [])
        self.assertEqual(m['userVectors'], [])
        self.assertEqual(m['itemVectors'], [])
        self.assertEqual(m['popularity'], {})


class ArtifactWriteTest(unittest.TestCase):
    def test_write_artifact_is_atomic_and_leaves_no_temp_files(self):
        model = {'version': 1, 'metadata': {}}
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'nested' / 'model.json'
            self.assertEqual(write_artifact(model, target), target)
            self.assertEqual(json.loads(target.read_text(encoding='utf-8')), model)
            self.assertEqual(list(target.parent.glob('*.tmp')), [])

    def test_write_artifact_replaces_existing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'model.json'
            target.write_text('stale', encoding='utf-8')
            write_artifact({'version': 2}, target)
            self.assertEqual(json.loads(target.read_text(encoding='utf-8')), {'version': 2})

    def test_main_writes_requested_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'demo-loans.json'
            source.write_text(json.dumps(_sample()), encoding='utf-8')
            target = Path(tmp) / 'artifacts' / 'model.json'
            main(['--input', str(source), '--output', str(target), '--factors', '3'])
            model = json.loads(target.read_text(encoding='utf-8'))
            self.assertEqual(model['factors'], 3)
            self.assertEqual(len(model['userVectors'][0]), 3)

    def test_main_labels_synthetic_artifacts(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'demo-loans.json'
            source.write_text(json.dumps(_sample()), encoding='utf-8')
            target = Path(tmp) / 'artifacts' / 'model.json'
            main(['--input', str(source), '--output', str(target), '--factors', '2'])
            self.assertIs(json.loads(target.read_text(encoding='utf-8'))['synthetic'], True)
            # An explicit --real override prevents a demo filename from
            # labelling a real-trained artifact unusable.
            main(['--input', str(source), '--output', str(target), '--factors', '2', '--real'])
            self.assertIs(json.loads(target.read_text(encoding='utf-8'))['synthetic'], False)

    def test_train_carries_synthetic_flag(self):
        self.assertIs(train(_sample(), factors=2, synthetic=True)['synthetic'], True)


def _sample():
    return {
        'patrons': [{'id': 1, 'code': 'P-0001'}, {'id': 2, 'code': 'P-0002'}],
        'books': [{'id': 1, 'title': 'A', 'author': 'X', 'genre': 'G'},
                  {'id': 2, 'title': 'B', 'author': 'X', 'genre': 'G'}],
        'loans': [{'patronId': 1, 'bookId': 1, 'checkoutAt': '2026-01-01'},
                  {'patronId': 2, 'bookId': 2, 'checkoutAt': '2026-01-02'}],
    }


if __name__ == '__main__':
    unittest.main()
