const { FIXED_REMINDER_HOURS } = require('../config');
const { parseTimeToMinutes } = require('../utils/datetime');
const { defaultStore } = require('./defaultStore');

function sanitizeService(service, fallbackDuration) {
  const duration = Number(service?.durationMinutes);
  const price = Number(service?.price);
  const normalizedName = String(service?.name || '').trim();
  const normalizedId =
    String(service?.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-') || `servico-${Date.now()}`;

  return {
    id: normalizedId,
    name: normalizedName || 'Serviço',
    price: Number.isFinite(price) && price >= 0 ? Number(price.toFixed(2)) : 0,
    durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : fallbackDuration
  };
}

function sanitizeBreakPeriod(period) {
  const start = String(period?.start || '').trim();
  const end = String(period?.end || '').trim();
  const startMinutes = parseTimeToMinutes(start);
  const endMinutes = parseTimeToMinutes(end);
  if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
    return null;
  }
  return { start, end };
}

function sanitizeBarberId(value, fallback = `barbeiro-${Date.now()}`) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || fallback;
}

function sanitizePhotoValue(value) {
  const normalized = String(value || '').trim();
  if (!normalized) return '';
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  return '';
}

function buildDefaultWeeklySchedule(baseConfig) {
  const defaultConfig = defaultStore().config;
  const fallbackOpenTime = String(baseConfig?.openTime || defaultConfig.openTime);
  const fallbackCloseTime = String(baseConfig?.closeTime || defaultConfig.closeTime);
  const openWeekdays = Array.isArray(baseConfig?.openWeekdays)
    ? baseConfig.openWeekdays.map(Number).filter((weekday) => Number.isInteger(weekday) && weekday >= 0 && weekday <= 6)
    : defaultConfig.openWeekdays;

  const byWeekday = new Map(
    (Array.isArray(baseConfig?.weeklySchedule) ? baseConfig.weeklySchedule : [])
      .map((entry) => ({
        weekday: Number(entry?.weekday),
        enabled: entry?.enabled === true,
        openTime: String(entry?.openTime || ''),
        closeTime: String(entry?.closeTime || '')
      }))
      .filter((entry) => Number.isInteger(entry.weekday) && entry.weekday >= 0 && entry.weekday <= 6)
      .map((entry) => [entry.weekday, entry])
  );

  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const existing = byWeekday.get(weekday);
    return {
      weekday,
      enabled: existing ? existing.enabled : openWeekdays.includes(weekday),
      openTime: existing?.openTime || fallbackOpenTime,
      closeTime: existing?.closeTime || fallbackCloseTime
    };
  });
}

function sanitizeWeeklySchedule(weeklySchedule, baseConfig) {
  const fallback = buildDefaultWeeklySchedule(baseConfig);
  if (!Array.isArray(weeklySchedule)) {
    return fallback;
  }

  const byWeekday = new Map();
  weeklySchedule.forEach((entry) => {
    const weekday = Number(entry?.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return;

    const rawEnabled = entry?.enabled;
    const enabled =
      rawEnabled === true ||
      rawEnabled === 1 ||
      rawEnabled === '1' ||
      rawEnabled === 'true' ||
      rawEnabled === 'on';
    const fallbackEntry = fallback.find((item) => item.weekday === weekday) || {};
    const openTime = String(entry?.openTime || fallbackEntry.openTime || baseConfig.openTime || defaultStore().config.openTime);
    const closeTime = String(entry?.closeTime || fallbackEntry.closeTime || baseConfig.closeTime || defaultStore().config.closeTime);
    const openMinutes = parseTimeToMinutes(openTime);
    const closeMinutes = parseTimeToMinutes(closeTime);

    if (enabled && (openMinutes === null || closeMinutes === null || closeMinutes <= openMinutes)) {
      return;
    }

    byWeekday.set(weekday, {
      weekday,
      enabled,
      openTime,
      closeTime
    });
  });

  return fallback.map((entry) => byWeekday.get(entry.weekday) || entry);
}

function sanitizeCloudinaryPublicId(value) {
  return String(value || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\s+/g, '');
}

function extractCloudinaryPublicIdFromUrl(value) {
  const normalized = String(value || '').trim();
  if (!normalized) return '';
  try {
    const parsed = new URL(normalized);
    if (!/res\.cloudinary\.com$/i.test(parsed.hostname)) return '';
    const uploadMarker = '/upload/';
    const uploadIndex = parsed.pathname.indexOf(uploadMarker);
    if (uploadIndex < 0) return '';
    let afterUpload = parsed.pathname.slice(uploadIndex + uploadMarker.length);
    const versionMatch = afterUpload.match(/\/v\d+\//);
    if (versionMatch?.index != null) {
      afterUpload = afterUpload.slice(versionMatch.index + versionMatch[0].length);
    }
    const lastSlash = afterUpload.lastIndexOf('/');
    if (lastSlash < 0) return '';
    const filename = afterUpload.slice(lastSlash + 1).replace(/\.[a-z0-9]+$/i, '');
    const folder = afterUpload.slice(0, lastSlash);
    return sanitizeCloudinaryPublicId(`${folder}/${filename}`);
  } catch (error) {
    return '';
  }
}

function deriveLegacyWindowFromWeeklySchedule(weeklySchedule, fallbackOpenTime, fallbackCloseTime) {
  const enabledEntries = (Array.isArray(weeklySchedule) ? weeklySchedule : []).filter((entry) => entry?.enabled);
  if (!enabledEntries.length) {
    return {
      openTime: String(fallbackOpenTime),
      closeTime: String(fallbackCloseTime)
    };
  }

  const openMinutes = enabledEntries
    .map((entry) => parseTimeToMinutes(entry.openTime))
    .filter((value) => value !== null);
  const closeMinutes = enabledEntries
    .map((entry) => parseTimeToMinutes(entry.closeTime))
    .filter((value) => value !== null);

  if (!openMinutes.length || !closeMinutes.length) {
    return {
      openTime: String(fallbackOpenTime),
      closeTime: String(fallbackCloseTime)
    };
  }

  const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

  return {
    openTime: toTime(Math.min(...openMinutes)),
    closeTime: toTime(Math.max(...closeMinutes))
  };
}

function normalizeBarbers(rawBarbers = [], baseConfig = {}) {
  const defaultConfig = defaultStore().config;
  const fallbackSchedule = sanitizeWeeklySchedule(baseConfig.weeklySchedule, {
    openTime: String(baseConfig.openTime || defaultConfig.openTime),
    closeTime: String(baseConfig.closeTime || defaultConfig.closeTime),
    openWeekdays: Array.isArray(baseConfig.openWeekdays) ? baseConfig.openWeekdays : defaultConfig.openWeekdays
  });
  const fallbackBreaks = (Array.isArray(baseConfig.breakPeriods) ? baseConfig.breakPeriods : [])
    .map(sanitizeBreakPeriod)
    .filter(Boolean);

  const inputBarbers = Array.isArray(rawBarbers) ? rawBarbers : [];
  const normalized = [];
  const seen = new Set();

  inputBarbers.forEach((barber, index) => {
    const id = sanitizeBarberId(barber?.id, `barbeiro-${index + 1}`);
    if (seen.has(id)) return;
    seen.add(id);

    const name = String(barber?.name || '').trim() || `Barbeiro ${index + 1}`;
    const weeklySchedule = sanitizeWeeklySchedule(barber?.weeklySchedule, {
      openTime: fallbackSchedule[1]?.openTime || defaultConfig.openTime,
      closeTime: fallbackSchedule[1]?.closeTime || defaultConfig.closeTime,
      openWeekdays: fallbackSchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
      weeklySchedule: fallbackSchedule
    });
    const breakPeriods = (Array.isArray(barber?.breakPeriods) ? barber.breakPeriods : fallbackBreaks)
      .map(sanitizeBreakPeriod)
      .filter(Boolean)
      .sort((a, b) => parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start));

    normalized.push({
      id,
      name,
      photo: sanitizePhotoValue(barber?.photo),
      photoPublicId: sanitizeCloudinaryPublicId(barber?.photoPublicId || extractCloudinaryPublicIdFromUrl(barber?.photo)),
      weeklySchedule,
      breakPeriods
    });
  });

  if (!normalized.length) {
    normalized.push({
      id: 'barbeiro-1',
      name: 'Barbeiro principal',
      photo: '',
      photoPublicId: '',
      weeklySchedule: fallbackSchedule,
      breakPeriods: fallbackBreaks
    });
  }

  return normalized;
}

function normalizeConfig(config = {}) {
  const base = defaultStore().config;
  const slotMinutes = Number(config.slotMinutes);
  const normalizedSlotMinutes = Number.isFinite(slotMinutes) && slotMinutes > 0 ? slotMinutes : base.slotMinutes;
  const rawServices = Array.isArray(config.services) ? config.services : base.services;

  const uniqueServices = [];
  const seen = new Set();
  rawServices.forEach((service) => {
    const normalized = sanitizeService(service, normalizedSlotMinutes);
    if (!seen.has(normalized.id)) {
      seen.add(normalized.id);
      uniqueServices.push(normalized);
    }
  });

  if (!uniqueServices.length) {
    uniqueServices.push(...base.services.map((service) => sanitizeService(service, normalizedSlotMinutes)));
  }

  const breakPeriods = (Array.isArray(config.breakPeriods) ? config.breakPeriods : [])
    .map(sanitizeBreakPeriod)
    .filter(Boolean)
    .sort((a, b) => parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start));

  const closedDateRules = [];
  const seenRules = new Set();
  const rawClosedDateRules = Array.isArray(config.closedDateRules) ? config.closedDateRules : [];
  rawClosedDateRules.forEach((rule) => {
    const date = String(rule?.date || '').trim();
    if (!date) return;
    const isFullDay = Boolean(rule?.fullDay);
    const start = String(rule?.start || '').trim();
    const end = String(rule?.end || '').trim();

    const barberIds = Array.isArray(rule?.barberIds)
      ? rule.barberIds.map((value) => String(value || '').trim()).filter(Boolean)
      : [];

    if (isFullDay) {
      const key = `${date}|full|${barberIds.join(',')}`;
      if (seenRules.has(key)) return;
      seenRules.add(key);
      closedDateRules.push({ date, fullDay: true, start: '', end: '', barberIds });
      return;
    }

    const startMinutes = parseTimeToMinutes(start);
    const endMinutes = parseTimeToMinutes(end);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return;
    }

    const key = `${date}|${start}|${end}|${barberIds.join(',')}`;
    if (seenRules.has(key)) return;
    seenRules.add(key);
    closedDateRules.push({ date, fullDay: false, start, end, barberIds });
  });

  (Array.isArray(config.closedDates) ? config.closedDates : [])
    .map(String)
    .forEach((date) => {
      const key = `${date}|full`;
      if (seenRules.has(key)) return;
      seenRules.add(key);
      closedDateRules.push({ date, fullDay: true, start: '', end: '', barberIds: [] });
    });

  const legacyOpenWeekdays = Array.isArray(config.openWeekdays)
    ? config.openWeekdays.map(Number).filter((value) => value >= 0 && value <= 6)
    : base.openWeekdays;

  const weeklySchedule = sanitizeWeeklySchedule(
    config.weeklySchedule,
    {
      openTime: String(config.openTime || base.openTime),
      closeTime: String(config.closeTime || base.closeTime),
      openWeekdays: legacyOpenWeekdays
    }
  );

  const legacyWindow = deriveLegacyWindowFromWeeklySchedule(
    weeklySchedule,
    String(config.openTime || base.openTime),
    String(config.closeTime || base.closeTime)
  );

  const barbers = normalizeBarbers(config.barbers, {
    openTime: legacyWindow.openTime,
    closeTime: legacyWindow.closeTime,
    openWeekdays: weeklySchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
    weeklySchedule,
    breakPeriods
  });

  return {
    slotMinutes: normalizedSlotMinutes,
    openTime: legacyWindow.openTime,
    closeTime: legacyWindow.closeTime,
    openWeekdays: weeklySchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
    weeklySchedule,
    closedDates: Array.isArray(config.closedDates) ? config.closedDates.map(String) : base.closedDates,
    closedDateRules,
    breakPeriods,
    barbers,
    services: uniqueServices,
    reminderHours: FIXED_REMINDER_HOURS
  };
}

module.exports = {
  normalizeConfig,
  normalizeBarbers,
  sanitizeWeeklySchedule,
  buildDefaultWeeklySchedule,
  deriveLegacyWindowFromWeeklySchedule,
  sanitizeService,
  sanitizeBreakPeriod,
  sanitizeBarberId,
  sanitizePhotoValue,
  sanitizeCloudinaryPublicId,
  extractCloudinaryPublicIdFromUrl
};
