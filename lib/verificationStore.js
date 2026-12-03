/**
 * lib/verificationStore.js
 *
 * Gestão de códigos de verificação com Redis + TTL automático.
 *
 * Substitui o `bookingVerificationStore` (Map em memória) do server.js original.
 * O Map em memória não funciona em Vercel (serverless): o request de "pedir código"
 * e o de "confirmar marcação" podem ir para instâncias diferentes — o código
 * simplesmente não existe na segunda instância.
 *
 * Com Redis, o estado é partilhado entre todas as instâncias.
 * O TTL garante limpeza automática sem necessidade de cron jobs.
 */

const { redis } = require('./redis');

const TTL_SECONDS    = 10 * 60; // 10 minutos (igual ao MVP)
const MAX_ATTEMPTS   = 5;       // igual ao MVP
const KEY_PREFIX     = 'verif'; // curto para economizar espaço

function _key(businessId, identifier) {
  // Suporta telefone ou email como identificador de verificação.
  const safeIdentifier = encodeURIComponent(String(identifier || '').trim().toLowerCase());
  return `${KEY_PREFIX}:${businessId}:${safeIdentifier}`;
}

/**
 * Guarda um código de verificação para o par (businessId, identifier).
 * Substitui qualquer código anterior para o mesmo par.
 */
async function storeVerificationCode(businessId, identifier, code) {
  await redis.set(_key(businessId, identifier), {
    code:       String(code),
    identifier: String(identifier),
    businessId: String(businessId),
    attempts:   0,
  }, { ex: TTL_SECONDS });
}

/**
 * Valida o código submetido.
 * Retorna { valid: true } ou { valid: false, error: string }.
 * Apaga o código após validação bem-sucedida (uso único).
 * Incrementa tentativas em caso de falha.
 */
async function validateVerificationCode(businessId, identifier, submittedCode) {
  const normalizedCode = String(submittedCode || '').replace(/\D/g, '');

  if (!normalizedCode || normalizedCode.length !== 6) {
    return { valid: false, error: 'Código de verificação inválido.' };
  }

  const key   = _key(businessId, identifier);
  const entry = await redis.get(key);

  // Entrada inexistente = expirou (TTL) ou nunca foi criada
  if (!entry) {
    return { valid: false, error: 'Código expirado ou inexistente. Pede um novo código.' };
  }

  // Limite de tentativas excedido
  if ((entry.attempts || 0) >= MAX_ATTEMPTS) {
    await redis.del(key);
    return { valid: false, error: 'Limite de tentativas excedido. Pede um novo código.' };
  }

  // Código errado — incrementar tentativas sem reset do TTL
  if (entry.code !== normalizedCode) {
    await redis.set(key, { ...entry, attempts: (entry.attempts || 0) + 1 }, { ex: TTL_SECONDS });
    return { valid: false, error: 'Código de verificação inválido.' };
  }

  // Código correto — apagar imediatamente para evitar reutilização
  await redis.del(key);
  return { valid: true };
}

module.exports = { storeVerificationCode, validateVerificationCode };
