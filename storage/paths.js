const path = require('path');
const { BUSINESSES_DIR, DEFAULT_BUSINESS_ID, STORE_PATH } = require('../config');
const { sanitizeBusinessId } = require('../utils/businessId');

function getBusinessStorePath(businessId) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  if (normalizedBusinessId === DEFAULT_BUSINESS_ID) {
    return STORE_PATH;
  }

  return path.join(BUSINESSES_DIR, `${normalizedBusinessId}.json`);
}

module.exports = { getBusinessStorePath };
