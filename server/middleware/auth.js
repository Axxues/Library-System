const jwt = require('jsonwebtoken');

function auth(req, res, next) {
  try {
    req.user = jwt.verify(
      (req.headers.authorization || '').replace('Bearer ', ''),
      process.env.JWT_SECRET
    );
    next();
  } catch {
    return res.status(401).json({ error: 'login required' });
  }
}

module.exports = auth;
