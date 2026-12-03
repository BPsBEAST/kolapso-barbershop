function applySecurityMiddleware(app) {
  try {
    const helmet = require('helmet');
    app.use(helmet({ contentSecurityPolicy: false }));
  } catch {
    console.warn('[Helmet] Pacote não instalado. Executa: npm install helmet');
  }
}

module.exports = { applySecurityMiddleware };
