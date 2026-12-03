const { loadStore, saveStore } = require('../../storage/store');
const { sendWhatsAppSafely } = require('../whatsapp');
const { formatDateTimeForBusinessTimezone, shouldSendMorningReminder } = require('../../utils/datetime');
const { getBusinessIdsForCleanup } = require('../../storage/businessIds');

async function runBookingReminders() {
  try {
    const businessIds = await getBusinessIdsForCleanup();
    const now = Date.now();

    await Promise.all(
      businessIds.map(async (businessId) => {
        const store = await loadStore(businessId);
        const bookings = Array.isArray(store.bookingRequests) ? store.bookingRequests : [];
        let hasUpdates = false;

        for (const booking of bookings) {
          if (booking?.status !== 'approved') continue;
          if (booking?.reminderSentAt) continue;

          const slotStartTimestamp = new Date(booking?.slotStart).getTime();
          if (!shouldSendMorningReminder(slotStartTimestamp, now)) continue;

          await sendWhatsAppSafely(
            booking.phone,
            `Olá ${booking.name}, lembramos que amanhã tens uma marcação (${booking.serviceName || 'serviço'}) para ${formatDateTimeForBusinessTimezone(
              booking.slotStart
            )}.`
          );

          booking.reminderSentAt = new Date().toISOString();
          hasUpdates = true;
        }

        if (hasUpdates) {
          await saveStore(store, businessId);
        }
      })
    );
  } catch (error) {
    console.error('Falha ao enviar lembretes automáticos:', error?.message || error);
  }
}

module.exports = { runBookingReminders };
