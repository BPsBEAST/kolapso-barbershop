const express = require('express');
const bcrypt = require('bcryptjs');
const { FIXED_REMINDER_HOURS, CLOUDINARY_BARBER_TRANSFORMATION, getBookingNotificationChannel } = require('../config');
const { requireAdmin } = require('../middleware/requireAdmin');
const { loadStore, saveStore } = require('../storage/store');
const { parseTimeToMinutes, formatDateTimeForBusinessTimezone } = require('../utils/datetime');
const {
  normalizeConfig,
  normalizeBarbers,
  sanitizeWeeklySchedule,
  deriveLegacyWindowFromWeeklySchedule
} = require('../storage/normalize');
const { buildAvailableSlots, groupSlotsByDay } = require('../services/slots');
const {
  getCloudinaryConfig,
  createCloudinarySignature,
  sanitizeCloudinaryFolder,
  executeCloudinaryCleanup
} = require('../services/cloudinary');
const { deleteGoogleCalendarEvent } = require('../services/googleCalendar');
const { sendWhatsAppSafely } = require('../services/whatsapp');
const { sendEmailSafely, normalizeEmailRecipient } = require('../services/email');
const { createApprovedBooking } = require('../services/bookings');

const router = express.Router();

router.get('/admin/dashboard', requireAdmin, async (req, res) => {
  try {
    const store = await loadStore(req.businessId);
    const requests = [...store.bookingRequests]
      .filter((request) => request.status === 'approved')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({
      config: store.config,
      availabilityByService: store.config.services.flatMap((service) =>
        (store.config.barbers || []).map((barber) => ({
          serviceId: service.id,
          barberId: barber.id,
          slots: groupSlotsByDay(buildAvailableSlots(store, service.id, barber.id))
        }))
      ),
      requests
    });
  } catch (error) {
    console.error('Falha ao carregar dashboard admin:', error?.message || error);
    return res.status(503).json({ error: 'Não foi possível carregar dados da base de dados.' });
  }
});

router.post('/admin/upload-image', requireAdmin, async (req, res) => {
  const cloudinaryConfig = getCloudinaryConfig();
  if (!cloudinaryConfig.isConfigured) {
    return res.status(503).json({
      error:
        `Cloudinary não configurado (${cloudinaryConfig.missing.join(', ')}). ` +
        'Define CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET ou CLOUDINARY_URL.'
    });
  }

  const dataUrl = String(req.body?.dataUrl || '').trim();
  if (!dataUrl.startsWith('data:image/')) {
    return res.status(400).json({ error: 'Imagem inválida. Envia um Data URL de imagem.' });
  }

  if (dataUrl.length > 10 * 1024 * 1024) {
    return res.status(413).json({ error: 'Imagem demasiado grande. Usa um ficheiro menor que 10MB.' });
  }

  const folder = sanitizeCloudinaryFolder(req.body?.folder || req.businessId);
  const timestamp = Math.floor(Date.now() / 1000);
  const signingParams = {
    folder,
    timestamp,
    transformation: CLOUDINARY_BARBER_TRANSFORMATION
  };
  const signature = createCloudinarySignature(signingParams, cloudinaryConfig.apiSecret);

  const payload = new URLSearchParams({
    file: dataUrl,
    api_key: cloudinaryConfig.apiKey,
    timestamp: String(timestamp),
    folder,
    transformation: CLOUDINARY_BARBER_TRANSFORMATION,
    signature
  });

  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: payload.toString()
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data?.error?.message || 'sem detalhe';
      console.error(`Falha upload Cloudinary (${response.status}): ${detail}`);
      return res.status(502).json({ error: 'Falha ao enviar imagem para o Cloudinary.' });
    }

    if (!data?.secure_url) {
      return res.status(502).json({ error: 'Cloudinary não devolveu URL da imagem.' });
    }

    return res.status(201).json({
      url: data.secure_url,
      originalUrl: data.secure_url,
      publicId: data.public_id || ''
    });
  } catch (error) {
    console.error('Erro de rede no upload Cloudinary:', error?.message || error);
    return res.status(502).json({ error: 'Sem ligação ao Cloudinary neste momento.' });
  }
});

router.post('/admin/config', requireAdmin, async (req, res) => {
  try {
    const {
      slotMinutes,
      openTime,
      closeTime,
      openWeekdays,
      weeklySchedule,
      closedDates,
      closedDateRules,
      breakPeriods,
      barbers,
      services
    } = req.body;

    const parsedSlotMinutes = Number(slotMinutes);
    const store = await loadStore(req.businessId);

    const scheduleInput = Array.isArray(weeklySchedule)
      ? weeklySchedule
      : [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        enabled: Array.isArray(openWeekdays) && openWeekdays.map(Number).includes(weekday),
        openTime: String(openTime || store.config.openTime),
        closeTime: String(closeTime || store.config.closeTime)
      }));

    const normalizedWeeklySchedule = sanitizeWeeklySchedule(scheduleInput, {
      openTime: String(openTime || store.config.openTime),
      closeTime: String(closeTime || store.config.closeTime),
      openWeekdays: Array.isArray(openWeekdays) ? openWeekdays.map(Number).filter((value) => value >= 0 && value <= 6) : store.config.openWeekdays,
      weeklySchedule: store.config.weeklySchedule
    });

    const hasOpenDay = normalizedWeeklySchedule.some((entry) => entry.enabled);
    if (!hasOpenDay) {
      return res.status(400).json({ error: 'Define pelo menos um dia com horário ativo.' });
    }

    const hasInvalidOpenDayTime = normalizedWeeklySchedule.some((entry) => {
      if (!entry.enabled) return false;
      const start = parseTimeToMinutes(entry.openTime);
      const end = parseTimeToMinutes(entry.closeTime);
      return start === null || end === null || end <= start;
    });

    if (hasInvalidOpenDayTime) {
      return res.status(400).json({ error: 'Verifica os horários dos dias ativos.' });
    }

    const normalizedBarbers = normalizeBarbers(Array.isArray(barbers) ? barbers : store.config.barbers, {
      openTime: String(openTime || store.config.openTime),
      closeTime: String(closeTime || store.config.closeTime),
      openWeekdays: normalizedWeeklySchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
      weeklySchedule: normalizedWeeklySchedule,
      breakPeriods: Array.isArray(breakPeriods) ? breakPeriods : store.config.breakPeriods
    });

    const hasAnyBarberOpenDay = normalizedBarbers.some((barber) =>
      (barber.weeklySchedule || []).some((entry) => entry.enabled)
    );

    if (!hasAnyBarberOpenDay) {
      return res.status(400).json({ error: 'Define pelo menos um barbeiro com dia ativo.' });
    }

    const legacyWindow = deriveLegacyWindowFromWeeklySchedule(
      normalizedWeeklySchedule,
      String(openTime || store.config.openTime),
      String(closeTime || store.config.closeTime)
    );

    store.config = normalizeConfig({
      ...store.config,
      slotMinutes: Number.isFinite(parsedSlotMinutes) && parsedSlotMinutes > 0 ? parsedSlotMinutes : store.config.slotMinutes,
      openTime: legacyWindow.openTime,
      closeTime: legacyWindow.closeTime,
      openWeekdays: normalizedWeeklySchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
      weeklySchedule: normalizedWeeklySchedule,
      closedDates: Array.isArray(closedDates) ? closedDates.map(String) : [],
      closedDateRules: Array.isArray(closedDateRules) ? closedDateRules : store.config.closedDateRules,
      breakPeriods: Array.isArray(breakPeriods) ? breakPeriods : store.config.breakPeriods,
      barbers: normalizedBarbers,
      services: Array.isArray(services) ? services : store.config.services,
      reminderHours: FIXED_REMINDER_HOURS
    });

    await saveStore(store, req.businessId);
    return res.status(200).json({ message: 'Configuração atualizada.', config: store.config });
  } catch (error) {
    console.error('Falha ao atualizar configuração:', error?.message || error);
    return res.status(503).json({ error: 'Não foi possível guardar configuração na base de dados.' });
  }
});

router.post('/admin/cloudinary/cleanup', requireAdmin, async (req, res) => {
  const scope = String(req.body?.scope || 'business').trim().toLowerCase();
  const dryRun = req.body?.dryRun !== false;

  try {
    const report = await executeCloudinaryCleanup({
      scope,
      businessId: req.businessId,
      dryRun,
      prefix: req.body?.prefix
    });
    return res.status(200).json(report);
  } catch (error) {
    console.error('Falha no cleanup Cloudinary:', error?.message || error);
    return res.status(502).json({ error: 'Não foi possível executar o cleanup de imagens no Cloudinary.' });
  }
});

router.delete('/admin/requests/:id', requireAdmin, async (req, res) => {
  const store = await loadStore(req.businessId);
  const requestIndex = store.bookingRequests.findIndex((request) => request.id === req.params.id);

  if (requestIndex === -1) {
    return res.status(404).json({ error: 'Pedido não encontrado.' });
  }

  const [removedBooking] = store.bookingRequests.splice(requestIndex, 1);
  await saveStore(store, req.businessId);

  try {
    await deleteGoogleCalendarEvent(removedBooking.googleCalendarEventId);
  } catch (error) {
    console.error('Falha ao eliminar evento Google Calendar:', error?.message || error);
  }

  let customerNotified = false;
  if (removedBooking.status === 'approved') {
    const notificationChannel = getBookingNotificationChannel();
    const cancellationMessage = `Olá ${removedBooking.name}, a tua marcação (${removedBooking.serviceName || 'serviço'}) para ${formatDateTimeForBusinessTimezone(removedBooking.slotStart)} foi cancelada pelo estabelecimento.`;

    if (notificationChannel === 'email' && normalizeEmailRecipient(removedBooking.email)) {
      await sendEmailSafely(removedBooking.email, 'Marcação cancelada pelo estabelecimento', cancellationMessage);
      customerNotified = true;
    } else if (notificationChannel === 'whatsapp' && removedBooking.phone) {
      await sendWhatsAppSafely(removedBooking.phone, cancellationMessage);
      customerNotified = true;
    }
  }

  return res.json({
    message: customerNotified
      ? 'Marcação eliminada e cliente notificado.'
      : 'Marcação eliminada. Não havia contacto válido para notificar pelo canal configurado.'
  });
});

router.post('/admin/manual-booking', requireAdmin, async (req, res) => {
  const { name, phone, slotStart, serviceId, barberId, email } = req.body;
  const notificationChannel = getBookingNotificationChannel();
  const normalizedPhone = String(phone || '').trim();
  const normalizedEmail = normalizeEmailRecipient(email);

  if (!name || !slotStart || !serviceId) {
    return res.status(400).json({ error: 'Nome, serviço e horário são obrigatórios.' });
  }

  if (notificationChannel === 'whatsapp' && !normalizedPhone) {
    return res.status(400).json({ error: 'Telefone é obrigatório para notificar por WhatsApp.' });
  }

  if (notificationChannel === 'email' && !normalizedEmail) {
    return res.status(400).json({ error: 'Email válido é obrigatório para notificar por email.' });
  }

  if (!barberId) {
    return res.status(400).json({ error: 'Seleciona um barbeiro.' });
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
    source: 'admin',
    message: false,
    notificationChannel,
    extraFields: {
      reviewedAt: new Date().toISOString()
    }
  });

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }

  const booking = result.booking;
  const confirmationMessage = `Olá ${booking.name}, a tua marcação (${booking.serviceName}) para ${formatDateTimeForBusinessTimezone(booking.slotStart)} foi criada pelo estabelecimento.`;

  if (notificationChannel === 'email') {
    await sendEmailSafely(booking.email, 'Marcação criada pelo estabelecimento', confirmationMessage);
  } else {
    await sendWhatsAppSafely(booking.phone, confirmationMessage);
  }

  return res.status(201).json({ message: 'Marcação manual criada e aprovada.' });
});

router.post('/admin/set-password', requireAdmin, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ error: 'A nova password deve ter pelo menos 8 caracteres.' });
    }
    const store = await loadStore(req.businessId);
    const newHash = await bcrypt.hash(String(newPassword), 12);
    if (!store.metadata) store.metadata = {};
    store.metadata.adminPasswordHash = newHash;
    await saveStore(store, req.businessId);
    return res.status(200).json({
      message: 'Password de admin atualizada para este negócio. A password global já não é usada para este tenant.'
    });
  } catch (err) {
    console.error('[set-password]', err?.message);
    return res.status(500).json({ error: 'Falha ao actualizar password.' });
  }
});

module.exports = router;
