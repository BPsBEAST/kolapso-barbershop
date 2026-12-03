const { saveStore } = require('../storage/store');
const { upsertSubscriber } = require('../storage/subscribers');
const { buildAvailableSlots } = require('./slots');
const { createGoogleCalendarEvent } = require('./googleCalendar');
const { sendWhatsAppSafely } = require('./whatsapp');
const { sendEmailSafely } = require('./email');
const { formatDateTimeForBusinessTimezone } = require('../utils/datetime');

async function createApprovedBooking({
  store,
  businessId,
  name,
  phone,
  email,
  slotStart,
  serviceId,
  barberId,
  source,
  message,
  notificationChannel = 'whatsapp',
  extraFields = {}
}) {
  const normalizedServiceId = String(serviceId).trim().toLowerCase();
  const service = store.config.services.find((item) => String(item.id || '').trim().toLowerCase() === normalizedServiceId);
  if (!service) {
    return { ok: false, status: 400, error: 'Serviço inválido.' };
  }

  const availableSlots = buildAvailableSlots(store, serviceId, barberId);
  const selectedSlot = availableSlots.find((slot) => slot.start === slotStart);

  if (!selectedSlot) {
    const unavailableMessage = source === 'admin'
      ? 'Horário indisponível para marcação manual.'
      : 'Este horário já não está disponível.';
    return { ok: false, status: 409, error: unavailableMessage };
  }

  const booking = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    name: String(name).trim(),
    phone: String(phone).trim(),
    email: String(email || '').trim(),
    slotStart: selectedSlot.start,
    slotEnd: selectedSlot.end,
    serviceId: service.id,
    serviceName: service.name,
    servicePrice: service.price,
    serviceDurationMinutes: service.durationMinutes,
    barberId: selectedSlot.barberId,
    barberName: selectedSlot.barberName,
    status: 'approved',
    source,
    adminComment: '',
    createdAt: new Date().toISOString(),
    googleCalendarEventId: '',
    ...extraFields
  };

  store.bookingRequests.push(booking);
  upsertSubscriber(store, { name: booking.name, phone: booking.phone, email: booking.email });

  await saveStore(store, businessId);

  if (store._conflict) {
    return { ok: false, status: 409, error: 'Este horário foi acabado de reservar. Por favor escolhe outro horário.' };
  }

  try {
    booking.googleCalendarEventId = (await createGoogleCalendarEvent(booking)) || '';
    if (booking.googleCalendarEventId) {
      await saveStore(store, businessId);
    }
  } catch (error) {
    console.error('Falha ao sincronizar marcação com Google Calendar:', error?.message || error);
  }

  const defaultConfirmationMessage = `Olá ${booking.name}, a tua marcação (${booking.serviceName}) para ${formatDateTimeForBusinessTimezone(booking.slotStart)} foi confirmada.`;
  if (message !== false && notificationChannel === 'email') {
    await sendEmailSafely(booking.email, 'Marcação confirmada', message || defaultConfirmationMessage);
  } else if (message !== false) {
    await sendWhatsAppSafely(booking.phone, message || defaultConfirmationMessage);
  }

  return { ok: true, booking };
}

module.exports = { createApprovedBooking };
