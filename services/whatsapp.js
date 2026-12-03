const { normalizePortugueseMobileNumber } = require('../utils/phone');

function getWhatsAppConfig() {
  const accessToken = String(process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
  const phoneNumberId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const apiVersion = String(process.env.WHATSAPP_API_VERSION || 'v20.0').trim();
  const baseUrl = String(process.env.WHATSAPP_API_URL || `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`).trim();

  if (!accessToken || !phoneNumberId) return null;

  return { accessToken, phoneNumberId, baseUrl };
}

function normalizeWhatsAppRecipient(to) {
  const digitsOnly = String(to || '').replace(/[^\d]/g, '');

  return normalizePortugueseMobileNumber(digitsOnly);
}

async function sendWhatsAppMessage(to, body) {
  const config = getWhatsAppConfig();
  const recipient = normalizeWhatsAppRecipient(to);

  if (!recipient) {
    throw new Error('Destinatário WhatsApp inválido.');
  }

  if (!config) {
    console.log(`[WHATSAPP SIMULADO] Para ${recipient}: ${body}`);
    return { simulated: true };
  }

  const response = await fetch(config.baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: {
        preview_url: false,
        body
      }
    })
  });

  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`WhatsApp retornou ${response.status}: ${details || 'sem detalhe'}`);
  }

  return response.json().catch(() => ({ ok: true }));
}

async function sendWhatsAppSafely(to, body) {
  try {
    await sendWhatsAppMessage(to, body);
  } catch (error) {
    console.error(`Falha ao enviar WhatsApp para ${to}:`, error?.message || error);
  }
}

module.exports = { sendWhatsAppMessage, sendWhatsAppSafely, getWhatsAppConfig, normalizeWhatsAppRecipient };
