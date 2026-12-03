/**
 * lib/businessRegistry.js
 *
 * Registo de business IDs ativos em Redis Set.
 *
 * Substitui o `ACTIVE_BUSINESS_IDS` (Set em memória) do server.js original.
 * Em Vercel serverless, cada instância tem o seu próprio Set — os cron jobs
 * liam de uma instância vazia e não processavam nenhum negócio.
 *
 * Com Redis Set, todos os business IDs que receberam pelo menos um request
 * ficam registados e disponíveis para os cron jobs independentemente da instância.
 */

const { redis } = require('./redis');

const SET_KEY = 'active_biz_ids';

/**
 * Regista um business_id no Set global.
 * Chamado pelo middleware attachBusinessId em cada request.
 * Silencioso em caso de erro — não deve afectar o request principal.
 */
async function registerBusinessId(businessId) {
  if (!businessId) return;
  try {
    await redis.sadd(SET_KEY, String(businessId));
  } catch (err) {
    // Não falha o request por causa disto
    console.warn('[Registry] Falha ao registar business_id:', err?.message);
  }
}

/**
 * Devolve todos os business IDs conhecidos.
 * Usado pelos cron jobs para saber que negócios processar.
 */
async function getActiveBusinessIds() {
  try {
    return await redis.smembers(SET_KEY);
  } catch (err) {
    console.warn('[Registry] Falha ao obter business IDs:', err?.message);
    return [];
  }
}

module.exports = { registerBusinessId, getActiveBusinessIds };
