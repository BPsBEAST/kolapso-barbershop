const express = require('express');
const { getBookingNotificationChannel } = require('../config');
const { storeVerificationCode, validateVerificationCode } = require('../lib/verificationStore');
const { smsRateLimit, bookingRateLimit } = require('../middleware/rateLimits');
const { loadStore } = require('../storage/store');
const { sanitizePhoneForVerification, generateBookingVerificationCode } = require('../utils/phone');
const { formatDateTimeForBusinessTimezone } = require('../utils/datetime');
const { verifyTurnstileToken } = require('../services/turnstile');
const { sendWhatsAppMessage } = require('../services/whatsapp');
const { sendEmailMessage, normalizeEmailRecipient } = require('../services/email');
const { createApprovedBooking } = require('../services/bookings');

const router = express.Router();
const { bookingEnabled }=require('../services/readiness');
router.use(['/booking-verification/send-code','/booking-verification/send-email-code','/booking-requests'],(req,res,next)=>bookingEnabled()?next():res.status(503).json({error:'Marcações online indisponíveis. Contacta a barbearia.'}));

router.post('/booking-verification/send-code', smsRateLimit, async (req, res) => {
  const { phone, turnstileToken } = req.body || {};
  const normalizedPhone = sanitizePhoneForVerification(phone);
  if (!normalizedPhone) {
    return res.status(400).json({ error: 'Telefone é obrigatório para validação.' });
  }

  const turnstileResult = await verifyTurnstileToken(turnstileToken, req.ip);
  if (!turnstileResult.ok) {
    return res.status(400).json({ error: turnstileResult.error || 'Falha na validação anti-bot.' });
  }

  const code = generateBookingVerificationCode();
  await storeVerificationCode(req.businessId, normalizedPhone, code);

  try { await sendWhatsAppMessage(normalizedPhone, `O teu código de verificação é ${code}. Válido por 10 minutos.`); } catch { return res.status(502).json({error:'Não foi possível enviar o código. Tenta novamente.'}); }
  return res.status(200).json({ message: 'Código de verificação enviado por WhatsApp.' });
});

router.post('/booking-verification/send-email-code', smsRateLimit, async (req, res) => {
  const { email, turnstileToken } = req.body || {};
  const normalizedEmail = normalizeEmailRecipient(email);

  if (!normalizedEmail) {
    return res.status(400).json({ error: 'Email válido é obrigatório para receber o código.' });
  }

  const turnstileResult = await verifyTurnstileToken(turnstileToken, req.ip);
  if (!turnstileResult.ok) {
    return res.status(400).json({ error: turnstileResult.error || 'Falha na validação anti-bot.' });
  }

  const code = generateBookingVerificationCode();
  await storeVerificationCode(req.businessId, normalizedEmail, code);

  try { await sendEmailMessage(normalizedEmail,'Código de verificação da tua marcação',`O teu código de verificação é ${code}. Válido por 10 minutos.`); } catch { return res.status(502).json({error:'Não foi possível enviar o código. Tenta novamente.'}); }
  return res.status(200).json({ message: 'Código de verificação enviado por email.' });
});

router.post('/booking-requests', bookingRateLimit, async (req, res) => {
  const { name, phone, slotStart, serviceId, barberId, email, acceptTerms, verificationCode } = req.body;
  const verificationChannel = getBookingNotificationChannel();
  const normalizedPhone = sanitizePhoneForVerification(phone);
  const normalizedEmail = normalizeEmailRecipient(email);

  if (!name || !slotStart || !serviceId) {
    return res.status(400).json({ error: 'Nome, serviço e horário são obrigatórios.' });
  }

  if (verificationChannel === 'whatsapp' && !normalizedPhone) {
    return res.status(400).json({ error: 'Telefone é obrigatório quando a verificação é por WhatsApp.' });
  }

  if (verificationChannel === 'email' && !normalizedEmail) {
    return res.status(400).json({ error: 'Email válido é obrigatório quando a verificação é por email.' });
  }

  if (!acceptTerms) {
    return res.status(400).json({ error: 'Tens de aceitar os termos e condições.' });
  }

  if (!barberId) {
    return res.status(400).json({ error: 'Seleciona um barbeiro.' });
  }

  const verificationIdentifier = verificationChannel === 'email' ? normalizedEmail : normalizedPhone;
  const codeResult = await validateVerificationCode(req.businessId, verificationIdentifier, verificationCode);
  if (!codeResult.valid) {
    return res.status(codeResult.error?.includes('tentativas') ? 429 : 400).json({ error: codeResult.error });
  }

  const store = await loadStore(req.businessId);

  const result = await createApprovedBooking({
    store,
    businessId: req.businessId,
    name,
    phone: normalizedPhone,
    email: normalizedEmail || email,
    slotStart,
    serviceId,
    barberId,
    source: 'client',
    message: null,
    notificationChannel: verificationChannel
  });

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }

  return res.status(201).json({
    message: 'Marcação confirmada com sucesso.',
    bookingId: result.booking.id
  });
});

module.exports = router;
