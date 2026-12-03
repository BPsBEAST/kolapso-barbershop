const { DEFAULT_VISIBILITY_DAYS, BUSINESS_TIMEZONE } = require('../config');
const {
  parseTimeToMinutes,
  getDayKeyInTimezone,
  getCurrentMinutesInTimezone,
  zonedDateTimeToUtcTimestamp
} = require('../utils/datetime');
const { sanitizeBarberId, sanitizeWeeklySchedule } = require('../storage/normalize');
const { getBookingRange } = require('../storage/bookings');

function calculateSlotStepMinutes(serviceDuration, fallbackSlotMinutes) {
  const normalizedServiceDuration = Number(serviceDuration);
  if (Number.isFinite(normalizedServiceDuration) && normalizedServiceDuration > 0) {
    return normalizedServiceDuration;
  }

  const normalizedFallback = Number(fallbackSlotMinutes);
  if (Number.isFinite(normalizedFallback) && normalizedFallback > 0) {
    return normalizedFallback;
  }

  return 30;
}

function mergeMinuteRanges(ranges = []) {
  const normalized = (Array.isArray(ranges) ? ranges : [])
    .filter((range) => Number.isFinite(range?.start) && Number.isFinite(range?.end) && range.end > range.start)
    .sort((a, b) => a.start - b.start);

  if (!normalized.length) {
    return [];
  }

  const merged = [normalized[0]];
  for (let index = 1; index < normalized.length; index += 1) {
    const current = normalized[index];
    const last = merged[merged.length - 1];

    if (current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
      continue;
    }

    merged.push({ ...current });
  }

  return merged;
}

function buildFreeMinuteRanges(dayStartMinutes, dayEndMinutes, blockedRanges) {
  const mergedBlocked = mergeMinuteRanges(
    blockedRanges
      .map((range) => ({
        start: Math.max(dayStartMinutes, range.start),
        end: Math.min(dayEndMinutes, range.end)
      }))
      .filter((range) => range.end > range.start)
  );

  if (!mergedBlocked.length) {
    return [{ start: dayStartMinutes, end: dayEndMinutes }];
  }

  const freeRanges = [];
  let cursor = dayStartMinutes;

  mergedBlocked.forEach((range) => {
    if (range.start > cursor) {
      freeRanges.push({ start: cursor, end: range.start });
    }
    cursor = Math.max(cursor, range.end);
  });

  if (cursor < dayEndMinutes) {
    freeRanges.push({ start: cursor, end: dayEndMinutes });
  }

  return freeRanges;
}

function appliesToBarber(rule = {}, barberId = '') {
  const targets = Array.isArray(rule?.barberIds) ? rule.barberIds.map(String) : [];
  if (!targets.length || targets.includes('__all__')) return true;
  return targets.includes(String(barberId));
}

function buildAvailableSlots(store, serviceId, barberId) {
  const { config, bookingRequests } = store;
  const fallbackSlotMinutes = Number(config.slotMinutes) || 30;
  const normalizedServiceId = String(serviceId || '').trim().toLowerCase();
  const selectedService = normalizedServiceId
    ? config.services.find((service) => String(service.id || '').trim().toLowerCase() === normalizedServiceId)
    : config.services[0];

  if (!selectedService) {
    return [];
  }

  const serviceDuration = Number(selectedService.durationMinutes) || fallbackSlotMinutes;
  const slotStepMinutes = calculateSlotStepMinutes(serviceDuration, fallbackSlotMinutes);
  const normalizedBarberId = sanitizeBarberId(barberId, '');
  const selectedBarber = normalizedBarberId
    ? (Array.isArray(config.barbers) ? config.barbers : []).find((barber) => barber.id === normalizedBarberId)
    : (Array.isArray(config.barbers) ? config.barbers[0] : null);

  if (!selectedBarber) {
    return [];
  }

  const weeklyScheduleByBarber = sanitizeWeeklySchedule(selectedBarber.weeklySchedule, {
    openTime: config.openTime,
    closeTime: config.closeTime,
    openWeekdays: config.openWeekdays
  });
  const weeklyScheduleByBusiness = sanitizeWeeklySchedule(config.weeklySchedule, {
    openTime: config.openTime,
    closeTime: config.closeTime,
    openWeekdays: config.openWeekdays
  });

  const breakRanges = (selectedBarber.breakPeriods || [])
    .map((period) => {
      const periodStart = parseTimeToMinutes(period.start);
      const periodEnd = parseTimeToMinutes(period.end);
      if (periodStart === null || periodEnd === null || periodEnd <= periodStart) return null;
      return { start: periodStart, end: periodEnd };
    })
    .filter(Boolean);

  const fullDayClosures = new Set(
    (config.closedDateRules || [])
      .filter((rule) => rule.fullDay && appliesToBarber(rule, selectedBarber.id))
      .map((rule) => rule.date)
  );
  const partialClosuresByDate = new Map();
  (config.closedDateRules || [])
    .filter((rule) => !rule.fullDay && appliesToBarber(rule, selectedBarber.id))
    .forEach((rule) => {
      const start = parseTimeToMinutes(rule.start);
      const end = parseTimeToMinutes(rule.end);
      if (start === null || end === null || end <= start) return;
      if (!partialClosuresByDate.has(rule.date)) {
        partialClosuresByDate.set(rule.date, []);
      }
      partialClosuresByDate.get(rule.date).push({ start, end });
    });

  const nowTimestamp = Date.now();
  const startDayKey = getDayKeyInTimezone(nowTimestamp, BUSINESS_TIMEZONE);
  const [startYear, startMonth, startDay] = startDayKey.split('-').map(Number);
  const daysAhead = DEFAULT_VISIBILITY_DAYS;

  const occupiedRanges =
    bookingRequests
      .filter((request) => request.status === 'approved' && sanitizeBarberId(request.barberId, '') === selectedBarber.id)
      .map((request) => getBookingRange(request, config))
      .filter(Boolean);

  const slots = [];
  for (let dayOffset = 0; dayOffset <= daysAhead; dayOffset += 1) {
    const baseUtcTimestamp = Date.UTC(startYear, startMonth - 1, startDay + dayOffset, 12, 0, 0);
    const dayKey = getDayKeyInTimezone(baseUtcTimestamp, BUSINESS_TIMEZONE);
    const [year, month, day] = dayKey.split('-').map(Number);
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

    const barberDaySchedule = weeklyScheduleByBarber.find((entry) => entry.weekday === weekday);
    const businessDaySchedule = weeklyScheduleByBusiness.find((entry) => entry.weekday === weekday);
    const barberDayStartMinutes = parseTimeToMinutes(barberDaySchedule?.openTime);
    const barberDayEndMinutes = parseTimeToMinutes(barberDaySchedule?.closeTime);
    const businessDayStartMinutes = parseTimeToMinutes(businessDaySchedule?.openTime);
    const businessDayEndMinutes = parseTimeToMinutes(businessDaySchedule?.closeTime);
    const dayStartMinutes = Math.max(barberDayStartMinutes ?? -1, businessDayStartMinutes ?? -1);
    const dayEndMinutes = Math.min(barberDayEndMinutes ?? -1, businessDayEndMinutes ?? -1);

    if (
      !barberDaySchedule?.enabled ||
      !businessDaySchedule?.enabled ||
      barberDayStartMinutes === null ||
      barberDayEndMinutes === null ||
      businessDayStartMinutes === null ||
      businessDayEndMinutes === null ||
      dayEndMinutes <= dayStartMinutes ||
      config.closedDates.includes(dayKey) ||
      fullDayClosures.has(dayKey)
    ) {
      continue;
    }

    const partialClosures = partialClosuresByDate.get(dayKey) || [];

    const dayStartTimestamp = zonedDateTimeToUtcTimestamp(dayKey, dayStartMinutes, BUSINESS_TIMEZONE);
    const dayEndTimestamp = zonedDateTimeToUtcTimestamp(dayKey, dayEndMinutes, BUSINESS_TIMEZONE);

    const bookingBlockedRanges = occupiedRanges
      .map((range) => {
        const clippedStart = Math.max(range.start, dayStartTimestamp);
        const clippedEnd = Math.min(range.end, dayEndTimestamp);
        if (clippedEnd <= clippedStart) return null;

        const start = Math.max(dayStartMinutes, Math.floor((clippedStart - dayStartTimestamp) / 60000) + dayStartMinutes);
        const end = Math.min(dayEndMinutes, Math.ceil((clippedEnd - dayStartTimestamp) / 60000) + dayStartMinutes);
        if (end <= start) return null;
        return { start, end };
      })
      .filter(Boolean);

    const nowBlockedRange = [];
    if (getDayKeyInTimezone(nowTimestamp, BUSINESS_TIMEZONE) === dayKey) {
      const minutesNow = getCurrentMinutesInTimezone(BUSINESS_TIMEZONE);
      const nextHourMinutes = (Math.floor(minutesNow / 60) + 1) * 60;
      const blockUntil = Math.min(dayEndMinutes, Math.max(dayStartMinutes, nextHourMinutes));
      if (blockUntil > dayStartMinutes) {
        nowBlockedRange.push({ start: dayStartMinutes, end: blockUntil });
      }
    }

    const blockedRanges = [...breakRanges, ...partialClosures, ...bookingBlockedRanges, ...nowBlockedRange];
    const freeRanges = buildFreeMinuteRanges(dayStartMinutes, dayEndMinutes, blockedRanges);

    freeRanges.forEach((freeRange) => {
      for (let minute = freeRange.start; minute + serviceDuration <= freeRange.end; minute += slotStepMinutes) {
        const slotStartTimestamp = zonedDateTimeToUtcTimestamp(dayKey, minute, BUSINESS_TIMEZONE);
        const slotEndTimestamp = slotStartTimestamp + serviceDuration * 60000;
        const slotStart = new Date(slotStartTimestamp);
        const slotEnd = new Date(slotEndTimestamp);

        slots.push({
          id: slotStart.toISOString(),
          start: slotStart.toISOString(),
          end: slotEnd.toISOString(),
          dayKey,
          serviceId: selectedService.id,
          barberId: selectedBarber.id,
          barberName: selectedBarber.name
        });
      }
    });
  }

  return slots;
}

function groupSlotsByDay(slots) {
  const days = new Map();

  slots.forEach((slot) => {
    if (!days.has(slot.dayKey)) {
      days.set(slot.dayKey, []);
    }
    days.get(slot.dayKey).push(slot);
  });

  return [...days.entries()].map(([day, daySlots]) => ({
    day,
    slots: daySlots.sort((a, b) => new Date(a.start) - new Date(b.start))
  }));
}

module.exports = {
  buildAvailableSlots,
  groupSlotsByDay,
  mergeMinuteRanges,
  buildFreeMinuteRanges,
  calculateSlotStepMinutes,
  appliesToBarber
};
