function getEmailConfig() {
  const apiKey = String(process.env.RESEND_API_KEY || process.env.EMAIL_API_TOKEN || '').trim();
  const from = String(process.env.EMAIL_FROM || '').trim();
  const apiUrl = String(process.env.EMAIL_API_URL || 'https://api.resend.com/emails').trim();

  if (!apiKey || !from) return null;

  return { apiKey, from, apiUrl };
}

function normalizeEmailRecipient(to) {
  const email = String(to || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '';
  return email;
}

async function sendEmailMessage(to, subject, text) {
  const recipient = normalizeEmailRecipient(to);

  if (!recipient) {
    throw new Error('Destinatário de email inválido.');
  }

  const config = getEmailConfig();
  if (!config) {
    console.log(`[EMAIL SIMULADO] Para ${recipient}: ${subject} — ${text}`);
    return { simulated: true };
  }

  const response = await fetch(config.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: config.from,
      to: [recipient],
      subject,
      text
    })
  });

  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`Email retornou ${response.status}: ${details || 'sem detalhe'}`);
  }

  return response.json().catch(() => ({ ok: true }));
}

async function sendEmailSafely(to, subject, text) {
  try {
    await sendEmailMessage(to, subject, text);
  } catch (error) {
    console.error(`Falha ao enviar email para ${to}:`, error?.message || error);
  }
}

module.exports = { sendEmailMessage, sendEmailSafely, getEmailConfig, normalizeEmailRecipient };
