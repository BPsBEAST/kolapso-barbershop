/**
 * middleware/rateLimits.js
 *
 * Rate limiting nas rotas públicas com estado partilhado via Redis.
 *
 * O Turnstile já protege o fluxo no browser, mas a API está exposta directamente.
 * Qualquer script pode chamar /api/booking-verification/send-code em loop,
 * gerando custos de WhatsApp. Este middleware impede isso ao nível da API.
 *
 * Limites:
 *   - WhatsApp (send-code):     3 pedidos por IP por 10 minutos
 *   - Marcações (booking): 20 pedidos por IP por hora
 *   - Disponibilidade:     60 pedidos por IP por minuto
 *
 * A chave inclui o IP e o business_id para limitar por tenant + utilizador,
 * evitando que um ataque a um tenant afecte os limites de outro.
 *
 * Fallback: se o Redis não estiver configurado, usa Map em memória
 * (adequado para desenvolvimento local — não partilhado entre instâncias em prod).
 */

const { redis } = require('../lib/redis');

// Fallback em memória quando Redis não disponível
const _memStore = new Map();

function _createLimiter({ windowMs, max, keyPrefix, message }) {
  return async function rateLimitMiddleware(req, res, next) {
    const ip         = req.ip || req.connection?.remoteAddress || 'unknown';
    const businessId = req.businessId || 'unknown';
    const key        = `rl:${keyPrefix}:${ip}:${businessId}`;

    try {
      if (redis.isConfigured()) {
        const count = await redis.incr(key);
        if (count === 1) {
          // Primeira invocação na janela — definir TTL
          await redis.expire(key, Math.ceil(windowMs / 1000));
        }
        if (count > max) {
          return res.status(429).json({ error: message });
        }
      } else {
        // Fallback em memória
        const now   = Date.now();
        const entry = _memStore.get(key);
        if (!entry || now > entry.resetAt) {
          _memStore.set(key, { count: 1, resetAt: now + windowMs });
        } else {
          entry.count += 1;
          if (entry.count > max) return res.status(429).json({ error: message });
        }
      }
    } catch (err) {
      // Em caso de erro no Redis, deixa passar (fail-open)
      // Preferimos não bloquear utilizadores legítimos por falha de infra
      console.error(`[RateLimit] Erro para ${key}:`, err?.message);
    }

    return next();
  };
}

const smsRateLimit = _createLimiter({
  windowMs: 10 * 60 * 1000,
  max:      3,
  keyPrefix: 'sms',
  message:  'Demasiados pedidos de código WhatsApp. Aguarda 10 minutos antes de tentar novamente.',
});

const bookingRateLimit = _createLimiter({
  windowMs: 60 * 60 * 1000,
  max:      20,
  keyPrefix: 'book',
  message:  'Demasiadas tentativas de marcação. Aguarda antes de tentar novamente.',
});

const availabilityRateLimit = _createLimiter({
  windowMs: 60 * 1000,
  max:      60,
  keyPrefix: 'avail',
  message:  'Demasiados pedidos de disponibilidade. Aguarda um momento.',
});

module.exports = { smsRateLimit, bookingRateLimit, availabilityRateLimit };
