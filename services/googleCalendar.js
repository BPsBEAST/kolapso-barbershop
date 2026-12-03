const crypto = require('crypto');
const { BUSINESS_TIMEZONE } = require('../config');

function decodeMultilineEnvValue(value) {
  return String(value || '').replace(/\\n/g, '\n').trim();
}

function getGoogleCalendarConfig() {
  const enabled = String(process.env.GOOGLE_CALENDAR_ENABLED || '').trim().toLowerCase() === 'true';
  const clientEmail = String(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKey = decodeMultilineEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '');
  const calendarId = String(process.env.GOOGLE_CALENDAR_ID || 'primary').trim() || 'primary';
  const missing = [];
  if (!clientEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  if (!privateKey) missing.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  if (!calendarId) missing.push('GOOGLE_CALENDAR_ID');
  return { enabled, clientEmail, privateKey, calendarId, isConfigured: missing.length === 0, missing };
}

function base64UrlEncode(input) {
  const buff = Buffer.isBuffer(input) ? input : Buffer.from(String(input));
  return buff.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

const GOOGLE_CALENDAR_COLOR_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

function getGoogleCalendarColorIdByBarber(barberId) {
  const normalizedBarberId = String(barberId || '').trim().toLowerCase();
  if (!normalizedBarberId) return null;
  let hash = 0;
  for (let index = 0; index < normalizedBarberId.length; index += 1) {
    hash = (hash * 31 + normalizedBarberId.charCodeAt(index)) >>> 0;
  }
  return GOOGLE_CALENDAR_COLOR_IDS[hash % GOOGLE_CALENDAR_COLOR_IDS.length];
}

async function getGoogleServiceAccessToken(config) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: config.clientEmail,
    scope: 'https://www.googleapis.com/auth/calendar',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };
  const header = { alg: 'RS256', typ: 'JWT' };
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(config.privateKey);
  const assertion = `${unsigned}.${base64UrlEncode(signature)}`;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }).toString()
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.access_token) {
    throw new Error(`OAuth Google falhou (${response.status}): ${data?.error_description || data?.error || 'sem detalhe'}`);
  }
  return data.access_token;
}

function buildGoogleCalendarEvent(booking) {
  const summaryParts = [booking.serviceName || 'Serviço', booking.name || 'Cliente'].filter(Boolean);
  const colorId = getGoogleCalendarColorIdByBarber(booking.barberId);
  const lines = [
    `Cliente: ${booking.name || '-'}`,
    `Telefone: ${booking.phone || '-'}`,
    `Email: ${booking.email || '-'}`,
    `Serviço: ${booking.serviceName || '-'}`,
    `Barbeiro: ${booking.barberName || '-'}`,
    `Origem: ${booking.source || '-'}`,
    `Booking ID: ${booking.id || '-'}`
  ];

  return {
    summary: summaryParts.join(' — '),
    description: lines.join('\n'),
    start: { dateTime: booking.slotStart, timeZone: BUSINESS_TIMEZONE },
    end: { dateTime: booking.slotEnd, timeZone: BUSINESS_TIMEZONE },
    ...(colorId ? { colorId } : {})
  };
}

async function createGoogleCalendarEvent(booking) {
  const config = getGoogleCalendarConfig();
  if (!config.enabled) return null;
  if (!config.isConfigured) {
    console.warn(`Google Calendar ativo mas incompleto: ${config.missing.join(', ')}`);
    return null;
  }

  const token = await getGoogleServiceAccessToken(config);
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildGoogleCalendarEvent(booking))
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.id) {
    throw new Error(`Falha ao criar evento Google Calendar (${response.status}): ${data?.error?.message || 'sem detalhe'}`);
  }

  return data.id;
}

async function deleteGoogleCalendarEvent(eventId) {
  if (!eventId) return;
  const config = getGoogleCalendarConfig();
  if (!config.enabled || !config.isConfigured) return;

  const token = await getGoogleServiceAccessToken(config);
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!response.ok && response.status !== 404) {
    const data = await response.json().catch(() => ({}));
    throw new Error(`Falha ao eliminar evento Google Calendar (${response.status}): ${data?.error?.message || 'sem detalhe'}`);
  }
}

module.exports = {
  getGoogleCalendarConfig,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent
};
