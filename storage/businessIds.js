const { getActiveBusinessIds } = require('../lib/businessRegistry');
const { getBusinessRegistry } = require('./store');
const { sanitizeBusinessId } = require('../utils/businessId');

async function getBusinessIdsForCleanup() {
  const businessIds = new Set();

  try {
    const registry = await getBusinessRegistry();
    const registryBusinessIds = Array.isArray(registry?.businesses)
      ? registry.businesses.map((entry) => sanitizeBusinessId(entry?.businessId)).filter(Boolean)
      : [];

    registryBusinessIds.forEach((businessId) => businessIds.add(businessId));
  } catch (error) {
    console.error('Falha ao obter registo de negócios para limpeza automática:', error?.message || error);
  }

  const activeIds = await getActiveBusinessIds();
  activeIds.forEach((businessId) => businessIds.add(businessId));

  return [...businessIds];
}

module.exports = { getBusinessIdsForCleanup };
