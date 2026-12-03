const { CRON_SECRET } = require('../config');

function requireCronSecret(req, res, next) {
  if (!CRON_SECRET) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'CRON_SECRET não configurado.' });
    }
    return next();
  }
  if (req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}

module.exports = { requireCronSecret };
