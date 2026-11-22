import unittest
from evaluate import evaluate, split_temporal
class EvalTest(unittest.TestCase):
    def test_temporal_split_is_chronological(self):
        loans = [{'patronId':1,'bookId':i,'checkoutAt':f'2026-01-{i:02d}'} for i in range(1,11)]
        train, test = split_temporal(loans, 0.8)
        self.assertEqual(len(train), 8)
        self.assertTrue(max(x['checkoutAt'] for x in train) <= min(x['checkoutAt'] for x in test))
    def test_metrics_are_bounded(self):
        data = {'patrons':[{'id':1,'code':'P-1'}],'books':[{'id':i,'title':str(i),'author':'A','genre':'G'} for i in range(1,6)],'loans':[{'patronId':1,'bookId':i,'checkoutAt':f'2026-01-{i:02d}'} for i in range(1,6)]}
        report = evaluate(data)
        for k in (3,5,10):
            for rule in ('strict','thesis'):
                for metric in ('precision','recall','mrr'):
                    v = report[rule][metric][k]
                    self.assertGreaterEqual(v, 0.0); self.assertLessEqual(v, 1.0)


if __name__ == '__main__':
    unittest.main()
