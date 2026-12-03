const path = require('path');
const { sanitizeBusinessSlug } = require('../utils/businessId');

const ROOT_DIR = path.join(__dirname, '..');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD_HASH = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STORE_PATH = path.join(DATA_DIR, 'data.json');
const LEGACY_STORE_PATH = path.join(DATA_DIR, 'store.json');
const BUSINESSES_DIR = path.join(DATA_DIR, 'businesses');
const DEFAULT_VISIBILITY_DAYS = 30;
const BUSINESS_REGISTRY_ID = '__business_registry__';
const DEFAULT_BUSINESS_SUFFIX = sanitizeBusinessSlug(process.env.DEFAULT_BUSINESS_SUFFIX || "kolapso");
const DEFAULT_BUSINESS_ID = `1-${DEFAULT_BUSINESS_SUFFIX}`;
const SUPABASE_TABLE = process.env.SUPABASE_TABLE || 'business_stores';
const STORAGE_MODE = String(process.env.STORAGE_MODE || 'auto').trim().toLowerCase();
const FIXED_REMINDER_HOURS = 24;
const BUSINESS_TIMEZONE = String(process.env.BUSINESS_TIMEZONE || 'Europe/Lisbon').trim() || 'Europe/Lisbon';
const CLOUDINARY_BARBER_TRANSFORMATION = 'f_auto,q_auto,w_400,h_400,c_fill,g_face';
const CLOUDINARY_CLEANUP_ENABLED = String(process.env.CLOUDINARY_CLEANUP_ENABLED || 'false').trim().toLowerCase() !== 'false';
const CLOUDINARY_CLEANUP_SCOPE = String(process.env.CLOUDINARY_CLEANUP_SCOPE || 'business').trim().toLowerCase() === 'business' ? 'business' : 'global';
const CLOUDINARY_CLEANUP_DRY_RUN = String(process.env.CLOUDINARY_CLEANUP_DRY_RUN || 'false').trim().toLowerCase() !== 'false';
const CLOUDINARY_CLEANUP_INTERVAL_HOURS = Number(process.env.CLOUDINARY_CLEANUP_INTERVAL_HOURS || 1);
const CLOUDINARY_CLEANUP_INTERVAL_MS = Number.isFinite(CLOUDINARY_CLEANUP_INTERVAL_HOURS) && CLOUDINARY_CLEANUP_INTERVAL_HOURS > 0
  ? CLOUDINARY_CLEANUP_INTERVAL_HOURS * 60 * 60 * 1000
  : 1 * 60 * 60 * 1000;
const TURNSTILE_SECRET_KEY = String(process.env.TURNSTILE_SECRET_KEY || '').trim();
const CRON_SECRET = String(process.env.CRON_SECRET || '').trim();
const REQUEST_BODY_LIMIT = process.env.REQUEST_BODY_LIMIT || '25mb';
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function getBookingNotificationChannel() {
  const channel = String(
    process.env.BOOKING_NOTIFICATION_CHANNEL ||
      process.env.ADMIN_MANUAL_BOOKING_NOTIFICATION_CHANNEL ||
      process.env.MANUAL_BOOKING_NOTIFICATION_CHANNEL ||
      'whatsapp'
  ).trim().toLowerCase();

  return channel === 'email' ? 'email' : 'whatsapp';
}

module.exports = {
  ROOT_DIR,
  PORT,
  ADMIN_PASSWORD_HASH,
  DATA_DIR,
  STORE_PATH,
  LEGACY_STORE_PATH,
  BUSINESSES_DIR,
  DEFAULT_VISIBILITY_DAYS,
  BUSINESS_REGISTRY_ID,
  DEFAULT_BUSINESS_SUFFIX,
  DEFAULT_BUSINESS_ID,
  SUPABASE_TABLE,
  STORAGE_MODE,
  FIXED_REMINDER_HOURS,
  BUSINESS_TIMEZONE,
  CLOUDINARY_BARBER_TRANSFORMATION,
  CLOUDINARY_CLEANUP_ENABLED,
  CLOUDINARY_CLEANUP_SCOPE,
  CLOUDINARY_CLEANUP_DRY_RUN,
  CLOUDINARY_CLEANUP_INTERVAL_HOURS,
  CLOUDINARY_CLEANUP_INTERVAL_MS,
  TURNSTILE_SECRET_KEY,
  CRON_SECRET,
  REQUEST_BODY_LIMIT,
  PUBLIC_DIR,
  getBookingNotificationChannel
};
