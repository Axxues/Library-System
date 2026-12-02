const router = require('express').Router();
const auth = require('../middleware/auth');
const { listLoans, loanSummary } = require('../services/loans.service');

// A bounded page keeps a long-lived library from dumping its whole loan table
// into one response. Callers page with ?limit=&offset= and filter with ?status=&q=.
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 1000;
const MAX_Q = 100;

// Exact totals for the tab badges, independent of the page size.
router.get('/summary', auth, async (req, res) => {
  res.json(await loanSummary());
});

router.get('/', auth, async (req, res) => {
  const rawLimit = Number(req.query.limit ?? DEFAULT_LIMIT);
  const rawOffset = Number(req.query.offset ?? 0);
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > MAX_LIMIT) {
    return res.status(400).json({ error: `limit must be 1-${MAX_LIMIT}` });
  }
  if (!Number.isInteger(rawOffset) || rawOffset < 0) return res.status(400).json({ error: 'offset must be 0 or more' });
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_Q) : '';

  res.json(await listLoans({ status: req.query.status, q, limit: rawLimit, offset: rawOffset }));
});

module.exports = router;
