const { TURNSTILE_SECRET_KEY } = require('../config');

async function verifyTurnstileToken(token, remoteIp) {
  if (!TURNSTILE_SECRET_KEY) {
    return { ok: true, skipped: true };
  }

  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) {
    return { ok: false, error: 'Validação anti-bot em falta. Atualiza a página e tenta novamente.' };
  }

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: TURNSTILE_SECRET_KEY,
        response: normalizedToken,
        remoteip: String(remoteIp || '').trim()
      }).toString()
    });

    if (!response.ok) {
      return { ok: false, error: 'Falha temporária na validação anti-bot. Tenta novamente.' };
    }

    const payload = await response.json().catch(() => null);
    if (payload?.success) {
      return { ok: true };
    }

    const errorCodes = Array.isArray(payload?.['error-codes']) ? payload['error-codes'] : [];
    if (errorCodes.includes('timeout-or-duplicate')) {
      return { ok: false, error: 'O token anti-bot expirou. Atualiza a página e pede novo código.' };
    }

    return { ok: false, error: 'Falha na validação anti-bot.' };
  } catch (error) {
    console.error('Erro ao validar token Turnstile:', error?.message || error);
    return { ok: false, error: 'Falha temporária na validação anti-bot. Tenta novamente.' };
  }
}

module.exports = { verifyTurnstileToken };
