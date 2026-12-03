function sanitizeBusinessName(value) {
  const normalized = String(value || '').trim();
  return normalized.slice(0, 120) || 'Negócio sem nome';
}

function sanitizeBusinessSlug(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized.slice(0, 48) || 'negocio-sem-nome';
}

function getBusinessIdLabel(entry = {}) {
  const normalizedBusinessId = String(entry.businessId || '').trim().toLowerCase();
  const fromId = normalizedBusinessId.includes('-') ? normalizedBusinessId.split('-').slice(1).join('-') : '';
  return sanitizeBusinessSlug(entry.businessIdLabel || fromId || entry.businessName);
}

function sanitizeBusinessType(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  return normalized.slice(0, 60) || 'geral';
}

function sanitizeBusinessId(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');

  if (!normalized) {
    const { DEFAULT_BUSINESS_ID } = require('../config');
    return DEFAULT_BUSINESS_ID;
  }
  return normalized.slice(0, 64);
}

function getBusinessIdFromRequest(req) {
  return sanitizeBusinessId(req.body?.businessId || req.query?.business_id || req.header('x-business-id'));
}

module.exports = {
  sanitizeBusinessId,
  sanitizeBusinessSlug,
  sanitizeBusinessName,
  sanitizeBusinessType,
  getBusinessIdLabel,
  getBusinessIdFromRequest
};
