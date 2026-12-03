const {
  CLOUDINARY_CLEANUP_ENABLED,
  CLOUDINARY_CLEANUP_INTERVAL_MS
} = require('../config');
const { getCloudinaryConfig } = require('../services/cloudinary');
const { runExpiredBookingsCleanup } = require('../services/cron/expiredCleanup');
const { runBookingReminders } = require('../services/cron/reminders');
const { runAutomaticCloudinaryCleanup } = require('../services/cron/cloudinaryCleanup');

function scheduleExpiredBookingsCleanup() {
  runExpiredBookingsCleanup();

  const now = new Date();
  const nextRun = new Date(now);
  nextRun.setHours(24, 0, 0, 0);
  const msUntilNextRun = nextRun.getTime() - now.getTime();

  setTimeout(() => {
    runExpiredBookingsCleanup();
    setInterval(runExpiredBookingsCleanup, 24 * 60 * 60 * 1000);
  }, msUntilNextRun);
}

function scheduleBookingReminders() {
  runBookingReminders();

  const now = new Date();
  const nextRun = new Date(now);
  nextRun.setHours(8, 0, 0, 0);
  if (nextRun <= now) {
    nextRun.setDate(nextRun.getDate() + 1);
  }
  const msUntilNextRun = nextRun.getTime() - now.getTime();

  setTimeout(() => {
    runBookingReminders();
    setInterval(runBookingReminders, 24 * 60 * 60 * 1000);
  }, msUntilNextRun);
}

function scheduleCloudinaryCleanup() {
  if (!CLOUDINARY_CLEANUP_ENABLED) return;
  if (!getCloudinaryConfig().isConfigured) {
    console.log('Cloudinary cleanup automático desativado: Cloudinary não configurado.');
    return;
  }

  runAutomaticCloudinaryCleanup();
  setInterval(runAutomaticCloudinaryCleanup, CLOUDINARY_CLEANUP_INTERVAL_MS);
}

function startLocalSchedulers() {
  scheduleExpiredBookingsCleanup();
  scheduleBookingReminders();
  scheduleCloudinaryCleanup();
}

module.exports = {
  scheduleExpiredBookingsCleanup,
  scheduleBookingReminders,
  scheduleCloudinaryCleanup,
  startLocalSchedulers
};
