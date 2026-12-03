const bcrypt = require('bcryptjs');
const { ADMIN_PASSWORD_HASH } = require('../config');
const { loadStore } = require('../storage/store');

let missingAdminHashLogged = false;

async function validateAdminPassword(req) {
  const password = String(req.header('x-admin-password') || '');
  if (!password) return false;

  try {
    const tenantStore = await loadStore(req.businessId);
    const tenantHash = String(tenantStore?.metadata?.adminPasswordHash || '').trim();
    if (tenantHash) {
      return bcrypt.compare(password, tenantHash);
    }
  } catch (err) {
    console.error('[Auth] Falha ao carregar store para validação:', err?.message);
  }

  if (!ADMIN_PASSWORD_HASH) {
    if (!missingAdminHashLogged) {
      console.error('ADMIN_PASSWORD_HASH não configurada e tenant sem hash próprio. Acesso admin bloqueado.');
      missingAdminHashLogged = true;
    }
    return false;
  }

  return bcrypt.compare(password, ADMIN_PASSWORD_HASH);
}

function requireAdmin(req, res, next) {
  validateAdminPassword(req)
    .then((isValid) => {
      if (!isValid) {
        return res.status(401).json({ error: 'Acesso negado' });
      }
      return next();
    })
    .catch((error) => {
      console.error('Erro ao validar password de admin:', error?.message || error);
      return res.status(500).json({ error: 'Falha interna de autenticação' });
    });
}

module.exports = { requireAdmin, validateAdminPassword };
