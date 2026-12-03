const { loadStore, saveStore } = require('../../storage/store');
const { pruneExpiredBookings } = require('../../storage/bookings');
const { sendWhatsAppSafely } = require('../whatsapp');
const { formatDateTimeForBusinessTimezone, shouldSendMorningReminder } = require('../../utils/datetime');
const {
  CLOUDINARY_CLEANUP_ENABLED,
  CLOUDINARY_CLEANUP_SCOPE,
  CLOUDINARY_CLEANUP_DRY_RUN
} = require('../../config');
const { getCloudinaryConfig, executeCloudinaryCleanup } = require('../cloudinary');
const { getBusinessIdsForCleanup } = require('../../storage/businessIds');

async function handleReminders() {
  const now = Date.now();
  const businessIds = await getBusinessIdsForCleanup();

  await Promise.allSettled(businessIds.map(async (businessId) => {
    try {
      const store = await loadStore(businessId);
      const bookings = Array.isArray(store.bookingRequests) ? store.bookingRequests : [];
      let hasUpdates = false;

      for (const booking of bookings) {
        if (booking?.status !== 'approved') continue;
        if (booking?.reminderSentAt) continue;

        const slotTs = new Date(booking?.slotStart).getTime();
        if (!shouldSendMorningReminder(slotTs, now)) continue;

        await sendWhatsAppSafely(
          booking.phone,
          `Olá ${booking.name}, lembramos que amanhã tens uma marcação (${booking.serviceName || 'serviço'}) para ${formatDateTimeForBusinessTimezone(booking.slotStart)}.`
        );

        booking.reminderSentAt = new Date().toISOString();
        hasUpdates = true;
      }

      if (hasUpdates) await saveStore(store, businessId);
    } catch (err) {
      console.error(`[Cron/Reminders] Falha em business_id=${businessId}:`, err?.message);
    }
  }));
}

async function handleCleanup() {
  const businessIds = await getBusinessIdsForCleanup();

  await Promise.allSettled(businessIds.map(async (businessId) => {
    try {
      const store = await loadStore(businessId);
      if (pruneExpiredBookings(store)) {
        await saveStore(store, businessId);
        console.log(`[Cron/Cleanup] Marcações expiradas removidas: business_id=${businessId}`);
      }
    } catch (err) {
      console.error(`[Cron/Cleanup] Falha em business_id=${businessId}:`, err?.message);
    }
  }));
}

async function handleCloudinaryCleanup() {
  if (!CLOUDINARY_CLEANUP_ENABLED) return;
  if (!getCloudinaryConfig().isConfigured) return;

  try {
    if (CLOUDINARY_CLEANUP_SCOPE === 'global') {
      const report = await executeCloudinaryCleanup({ scope: 'global', dryRun: CLOUDINARY_CLEANUP_DRY_RUN });
      console.log(`[Cron/Cloudinary] scope=global scanned=${report.scannedAssets} orphan=${report.orphanCount}`);
      return;
    }

    const businessIds = await getBusinessIdsForCleanup();
    for (const businessId of businessIds) {
      const report = await executeCloudinaryCleanup({ scope: 'business', businessId, dryRun: CLOUDINARY_CLEANUP_DRY_RUN });
      console.log(`[Cron/Cloudinary] business=${businessId} scanned=${report.scannedAssets} orphan=${report.orphanCount}`);
    }
  } catch (err) {
    console.error('[Cron/Cloudinary] Falha:', err?.message);
  }
}

module.exports = { handleReminders, handleCleanup, handleCloudinaryCleanup };
