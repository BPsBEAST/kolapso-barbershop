const express = require('express');
const { REQUEST_BODY_LIMIT, PUBLIC_DIR } = require('./config');
const { applySecurityMiddleware } = require('./middleware/security');
const { attachBusinessId } = require('./middleware/attachBusinessId');
const { mountRoutes } = require('./routes');

function createApp() {
  const app = express();

  applySecurityMiddleware(app);

  app.use(express.json({ limit: REQUEST_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: REQUEST_BODY_LIMIT }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    express.static(PUBLIC_DIR, {
      setHeaders: (res, filePath) => {
        if (/\.(html|js|css)$/.test(filePath)) {
          res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.set('Pragma', 'no-cache');
          res.set('Expires', '0');
        }
      }
    })
  );

  app.use(attachBusinessId);
  mountRoutes(app);

  return app;
}

module.exports = { createApp };
