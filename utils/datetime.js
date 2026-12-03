const { BUSINESS_TIMEZONE } = require('../config');

function parseTimeToMinutes(value) {
  const [h, m] = String(value || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

const datePartFormatterCache = new Map();

function getDatePartFormatter(timeZone) {
  const cacheKey = `datetime:${timeZone}`;
  if (!datePartFormatterCache.has(cacheKey)) {
    datePartFormatterCache.set(
      cacheKey,
      new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
    );
  }
  return datePartFormatterCache.get(cacheKey);
}

function getZonedDateParts(input, timeZone) {
  const parts = getDatePartFormatter(timeZone).formatToParts(new Date(input));
  const byType = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(byType.get('year')),
    month: Number(byType.get('month')),
    day: Number(byType.get('day')),
    hour: Number(byType.get('hour')),
    minute: Number(byType.get('minute')),
    second: Number(byType.get('second'))
  };
}

function getTimezoneOffsetMinutes(timestamp, timeZone) {
  const zoned = getZonedDateParts(timestamp, timeZone);
  const asUtcTimestamp = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute, zoned.second);
  return (asUtcTimestamp - timestamp) / 60000;
}

function zonedDateTimeToUtcTimestamp(dayKey, minutes, timeZone) {
  const [year, month, day] = dayKey.split('-').map(Number);
  let timestamp = Date.UTC(year, month - 1, day, Math.floor(minutes / 60), minutes % 60, 0);
  const initialOffset = getTimezoneOffsetMinutes(timestamp, timeZone);
  timestamp -= initialOffset * 60000;
  const adjustedOffset = getTimezoneOffsetMinutes(timestamp, timeZone);
  if (adjustedOffset !== initialOffset) {
    timestamp -= (adjustedOffset - initialOffset) * 60000;
  }
  return timestamp;
}

function getDayKeyInTimezone(input, timeZone) {
  const zoned = getZonedDateParts(input, timeZone);
  return `${zoned.year}-${String(zoned.month).padStart(2, '0')}-${String(zoned.day).padStart(2, '0')}`;
}

function getCurrentMinutesInTimezone(timeZone) {
  const zonedNow = getZonedDateParts(Date.now(), timeZone);
  return zonedNow.hour * 60 + zonedNow.minute;
}

function formatDateTimeForBusinessTimezone(input, timeZone = BUSINESS_TIMEZONE) {
  const timestamp = new Date(input).getTime();
  if (!Number.isFinite(timestamp)) return 'data/hora inválida';
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(timestamp));
}

function getDateKeyInBusinessTimezone(timestamp, timeZone = BUSINESS_TIMEZONE) {
  if (!Number.isFinite(timestamp)) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(timestamp));
}

function addDaysToDateKey(dayKey, days) {
  const [year, month, day] = String(dayKey || '').split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return '';
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function shouldSendMorningReminder(slotStartTimestamp, nowTimestamp, timeZone = BUSINESS_TIMEZONE) {
  if (!Number.isFinite(slotStartTimestamp) || !Number.isFinite(nowTimestamp)) return false;
  if (slotStartTimestamp <= nowTimestamp) return false;
  const tomorrowKey = addDaysToDateKey(getDateKeyInBusinessTimezone(nowTimestamp, timeZone), 1);
  return getDateKeyInBusinessTimezone(slotStartTimestamp, timeZone) === tomorrowKey;
}

module.exports = {
  parseTimeToMinutes,
  getDatePartFormatter,
  getZonedDateParts,
  getTimezoneOffsetMinutes,
  zonedDateTimeToUtcTimestamp,
  getDayKeyInTimezone,
  getCurrentMinutesInTimezone,
  formatDateTimeForBusinessTimezone,
  getDateKeyInBusinessTimezone,
  addDaysToDateKey,
  shouldSendMorningReminder
};
