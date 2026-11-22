import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from evaluate import evaluate, main, split_temporal


def _data():
    return {
        'patrons': [{'id': 1, 'code': 'P-1'}],
        'books': [{'id': i, 'title': str(i), 'author': 'A', 'genre': 'G'} for i in range(1, 6)],
        'loans': [{'patronId': 1, 'bookId': i, 'checkoutAt': f'2026-01-{i:02d}'} for i in range(1, 6)],
    }


class EvalTest(unittest.TestCase):
    def test_temporal_split_is_chronological(self):
        loans = [{'patronId': 1, 'bookId': i, 'checkoutAt': f'2026-01-{i:02d}'} for i in range(1, 11)]
        train, test = split_temporal(loans, 0.8)
        self.assertEqual(len(train), 8)
        self.assertTrue(max(x['checkoutAt'] for x in train) <= min(x['checkoutAt'] for x in test))

    def test_metrics_are_bounded(self):
        report = evaluate(_data())
        for k in (3, 5, 10):
            for rule in ('strict', 'thesis'):
                for metric in ('precision', 'recall', 'mrr'):
                    v = report[rule][metric][k]
                    self.assertGreaterEqual(v, 0.0)
                    self.assertLessEqual(v, 1.0)

    def test_evaluate_does_not_print_by_default(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            report = evaluate(_data())
        self.assertEqual(out.getvalue(), '')
        self.assertIn('meta', report)

    def test_cli_synthetic_override_and_quiet(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'demo-loans.json'
            source.write_text(json.dumps(_data()), encoding='utf-8')
            noisy = io.StringIO()
            with contextlib.redirect_stdout(noisy):
                report = main(['--input', str(source), '--real', '--quiet'])
            self.assertEqual(noisy.getvalue(), '')
            self.assertIs(report['meta']['synthetic'], False)

            flagged = io.StringIO()
            with contextlib.redirect_stdout(flagged):
                report = main(['--input', str(source), '--synthetic'])
            self.assertIs(report['meta']['synthetic'], True)
            self.assertIn('SYNTHETIC DATA', flagged.getvalue())


if __name__ == '__main__':
    unittest.main()
