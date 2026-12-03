const fs = require('fs');
const path = require('path');
const { DATA_DIR, DEFAULT_BUSINESS_ID, LEGACY_STORE_PATH } = require('../config');
const { sanitizeBusinessId } = require('../utils/businessId');
const { defaultStore } = require('./defaultStore');
const { normalizeConfig } = require('./normalize');
const { normalizeBookingRequests, pruneExpiredBookings } = require('./bookings');
const { normalizeSubscribers, enrichSubscribersEmailFromBookings } = require('./subscribers');
const { getBusinessStorePath } = require('./paths');

function hasStoreDataToMigrate(store) {
  if (!store || typeof store !== 'object') return false;

  const base = defaultStore();
  const hasSubscribers = Array.isArray(store.subscribers) && store.subscribers.length > 0;
  const hasBookingRequests = Array.isArray(store.bookingRequests) && store.bookingRequests.length > 0;
  const hasServices = Array.isArray(store.config?.services) && store.config.services.length > 0;
  const configChanged = JSON.stringify(store.config || {}) !== JSON.stringify(base.config);

  return hasSubscribers || hasBookingRequests || hasServices || configChanged;
}

function loadLocalStore(businessId = DEFAULT_BUSINESS_ID) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  const businessStorePath = getBusinessStorePath(normalizedBusinessId);
  const isDefaultBusiness = normalizedBusinessId === DEFAULT_BUSINESS_ID;
  const primaryExists = fs.existsSync(businessStorePath);
  const legacyExists = isDefaultBusiness && fs.existsSync(LEGACY_STORE_PATH);

  if (primaryExists || legacyExists) {
    const base = defaultStore();
    const primaryStore = primaryExists ? JSON.parse(fs.readFileSync(businessStorePath, 'utf8')) : null;
    const legacyStore = legacyExists ? JSON.parse(fs.readFileSync(LEGACY_STORE_PATH, 'utf8')) : null;

    let sourceStore = primaryStore || legacyStore;
    if (primaryStore && legacyStore) {
      const primaryMtime = fs.statSync(businessStorePath).mtimeMs;
      const legacyMtime = fs.statSync(LEGACY_STORE_PATH).mtimeMs;
      sourceStore = legacyMtime > primaryMtime ? legacyStore : primaryStore;
    }

    const normalizedConfig = normalizeConfig({
      ...base.config,
      ...(sourceStore?.config || {})
    });

    const normalizedBookingRequests = normalizeBookingRequests(sourceStore?.bookingRequests, normalizedConfig);
    const sourceBookingRequests = Array.isArray(sourceStore?.bookingRequests) ? sourceStore.bookingRequests : [];
    const normalizedSubscribers = normalizeSubscribers(sourceStore?.subscribers);
    const sourceSubscribers = Array.isArray(sourceStore?.subscribers) ? sourceStore.subscribers : [];

    const subscribersWithRecoveredEmails = enrichSubscribersEmailFromBookings(normalizedSubscribers, normalizedBookingRequests);

    const normalizedStore = {
      ...base,
      ...sourceStore,
      config: normalizedConfig,
      subscribers: subscribersWithRecoveredEmails,
      bookingRequests: normalizedBookingRequests
    };

    const hadExpiredBookings = pruneExpiredBookings(normalizedStore);
    const hadRejectedBookings = sourceBookingRequests.length !== normalizedBookingRequests.length;
    const hadSubscribersNormalized = JSON.stringify(sourceSubscribers) !== JSON.stringify(subscribersWithRecoveredEmails);
    const hasWeeklyScheduleInSource = Array.isArray(sourceStore?.config?.weeklySchedule) && sourceStore.config.weeklySchedule.length === 7;

    if (hadExpiredBookings || hadRejectedBookings || hadSubscribersNormalized || !primaryExists || (isDefaultBusiness && !legacyExists) || !hasWeeklyScheduleInSource) {
      saveLocalStore(normalizedStore, normalizedBusinessId);
    }
    return normalizedStore;
  }

  return defaultStore();
}

function saveLocalStore(store, businessId = DEFAULT_BUSINESS_ID) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  const businessStorePath = getBusinessStorePath(normalizedBusinessId);
  fs.mkdirSync(path.dirname(businessStorePath), { recursive: true });
  fs.writeFileSync(businessStorePath, JSON.stringify(store, null, 2));

  if (normalizedBusinessId === DEFAULT_BUSINESS_ID) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LEGACY_STORE_PATH, JSON.stringify(store, null, 2));
  }
}

module.exports = { loadLocalStore, saveLocalStore, hasStoreDataToMigrate };
