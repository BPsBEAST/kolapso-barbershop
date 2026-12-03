/**
 * lib/redis.js
 *
 * Cliente Redis via Upstash REST API.
 * Substitui o Map em memória (bookingVerificationStore) e o Set (ACTIVE_BUSINESS_IDS),
 * que não funcionam em infraestrutura serverless (Vercel) porque cada request pode
 * correr numa instância diferente.
 *
 * Variáveis de ambiente necessárias (adicionar ao .env e ao Vercel):
 *   UPSTASH_REDIS_REST_URL   — URL do Redis Upstash (ex: https://xxx.upstash.io)
 *   UPSTASH_REDIS_REST_TOKEN — Token de autenticação Upstash
 *
 * Como obter:
 *   1. Criar conta gratuita em https://upstash.com
 *   2. Criar database Redis
 *   3. Copiar "REST URL" e "REST Token" para as variáveis acima
 *
 * Fallback: se as variáveis não estiverem definidas, usa Map/Set em memória
 * (comportamento idêntico ao MVP — adequado para desenvolvimento local).
 */

const UPSTASH_URL   = String(process.env.UPSTASH_REDIS_REST_URL   || '').trim();
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

// Fallback em memória (desenvolvimento local sem Redis)
const _memMap = new Map();
const _memSets = new Map();
let _warnedFallback = false;

function _warnFallback() {
  if (_warnedFallback) return;
  _warnedFallback = true;
  console.warn(
    '[Redis] UPSTASH_REDIS_REST_URL/TOKEN não configurados. ' +
    'A usar Map em memória — NÃO adequado em produção serverless (Vercel).\n' +
    'Configura as variáveis UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN.'
  );
}

async function _cmd(...args) {
  const url = `${UPSTASH_URL}/${args.map(encodeURIComponent).join('/')}`;
  const res  = await fetch(url, { headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Redis ${args[0]} falhou (${res.status}): ${text}`);
  }
  return (await res.json()).result;
}

const redis = {
  isConfigured: () => Boolean(UPSTASH_URL && UPSTASH_TOKEN),

  /** GET key → valor deserializado, ou null se não existir */
  async get(key) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      const entry = _memMap.get(key);
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) { _memMap.delete(key); return null; }
      return entry.value;
    }
    const raw = await _cmd('GET', key);
    if (raw === null || raw === undefined) return null;
    try { return JSON.parse(raw); } catch { return raw; }
  },

  /** SET key value [EX seconds] [NX] */
  async set(key, value, { ex, nx } = {}) {
    const serialized = JSON.stringify(value);
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      if (nx && _memMap.has(key)) return null;
      _memMap.set(key, { value, expiresAt: ex ? Date.now() + ex * 1000 : null });
      return 'OK';
    }
    const args = ['SET', key, serialized];
    if (ex)  args.push('EX', String(ex));
    if (nx)  args.push('NX');
    return _cmd(...args);
  },

  /** DEL key */
  async del(key) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) { _warnFallback(); _memMap.delete(key); return 1; }
    return _cmd('DEL', key);
  },

  /** SADD key member [member ...] */
  async sadd(key, ...members) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      if (!_memSets.has(key)) _memSets.set(key, new Set());
      members.forEach((m) => _memSets.get(key).add(m));
      return members.length;
    }
    return _cmd('SADD', key, ...members);
  },

  /** SMEMBERS key → array de membros */
  async smembers(key) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      return [...(_memSets.get(key) || new Set())];
    }
    const result = await _cmd('SMEMBERS', key);
    return Array.isArray(result) ? result : [];
  },

  /** INCR key → novo valor */
  async incr(key) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      const entry = _memMap.get(key);
      const next  = (Number(entry?.value) || 0) + 1;
      _memMap.set(key, { value: next, expiresAt: entry?.expiresAt || null });
      return next;
    }
    return _cmd('INCR', key);
  },

  /** EXPIRE key seconds */
  async expire(key, seconds) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) {
      _warnFallback();
      const entry = _memMap.get(key);
      if (entry) entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    }
    return _cmd('EXPIRE', key, String(seconds));
  },
};

module.exports = { redis };
