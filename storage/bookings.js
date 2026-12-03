const { sanitizeBarberId } = require('./normalize');

function getServiceDurationMap(config = {}) {
  const services = Array.isArray(config.services) ? config.services : [];
  return new Map(
    services.map((service) => [String(service.id || '').trim().toLowerCase(), Number(service.durationMinutes) || 0])
  );
}

function buildLegacyBookingId(request, index = 0) {
  const stableFields = [
    request?.createdAt,
    request?.slotStart,
    request?.start,
    request?.slotEnd,
    request?.end,
    request?.serviceId,
    request?.phone,
    request?.name,
    index
  ];

  const stableKey = stableFields
    .map((value) => String(value || '').trim().toLowerCase())
    .join('|');

  const slug = stableKey.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `legacy-${slug || index}`;
}

function getBookingRange(request, config = {}) {
  const slotStart = new Date(request?.slotStart || request?.start);
  if (!Number.isFinite(slotStart.getTime())) {
    return null;
  }

  const startMs = slotStart.getTime();
  const serviceDurationById = getServiceDurationMap(config);
  const directDurationCandidates = [
    Number(request?.serviceDurationMinutes),
    Number(request?.durationMinutes),
    Number(request?.duration),
    Number(request?.service?.durationMinutes),
    Number(request?.service?.duration)
  ];
  const directDuration = directDurationCandidates.find((value) => Number.isFinite(value) && value > 0);
  const serviceDuration = serviceDurationById.get(String(request?.serviceId || '').trim().toLowerCase());

  const derivedEndCandidates = [];
  const parsedSlotEnd = new Date(request?.slotEnd || request?.end);
  if (Number.isFinite(parsedSlotEnd.getTime()) && parsedSlotEnd.getTime() > startMs) {
    derivedEndCandidates.push(parsedSlotEnd.getTime());
  }

  if (Number.isFinite(directDuration) && directDuration > 0) {
    derivedEndCandidates.push(startMs + directDuration * 60 * 1000);
  }

  if (Number.isFinite(serviceDuration) && serviceDuration > 0) {
    derivedEndCandidates.push(startMs + serviceDuration * 60 * 1000);
  }

  if (derivedEndCandidates.length > 0) {
    return {
      start: startMs,
      end: Math.min(...derivedEndCandidates)
    };
  }

  const fallbackDuration = Number(config?.slotMinutes) || 30;

  return {
    start: startMs,
    end: startMs + fallbackDuration * 60 * 1000
  };
}

function getStartOfTodayTimestamp() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return startOfToday.getTime();
}

function pruneExpiredBookings(store) {
  const startOfToday = getStartOfTodayTimestamp();
  const currentRequests = Array.isArray(store.bookingRequests) ? store.bookingRequests : [];
  const keptRequests = currentRequests.filter((request) => {
    const range = getBookingRange(request, store?.config || {});
    if (!range) return false;
    return range.end >= startOfToday;
  });

  if (keptRequests.length === currentRequests.length) {
    return false;
  }

  store.bookingRequests = keptRequests;
  return true;
}

function normalizeBookingRequests(requests, config = {}) {
  if (!Array.isArray(requests)) return [];

  return requests
    .map((request, index) => {
      const range = getBookingRange(request, config);
      if (!range) return null;

      const normalizedId = String(request?.id || '').trim() || buildLegacyBookingId(request, index);
      const normalizedStatus = 'approved';

      const fallbackBarber = Array.isArray(config?.barbers) && config.barbers.length ? config.barbers[0] : null;
      const normalizedBarberId = sanitizeBarberId(request?.barberId, fallbackBarber?.id || 'barbeiro-1');
      const matchedBarber = (Array.isArray(config?.barbers) ? config.barbers : []).find((barber) => barber.id === normalizedBarberId) || fallbackBarber;

      return {
        ...request,
        id: normalizedId,
        email: String(request?.email || '').trim(),
        slotStart: new Date(range.start).toISOString(),
        slotEnd: new Date(range.end).toISOString(),
        barberId: matchedBarber?.id || normalizedBarberId,
        barberName: matchedBarber?.name || String(request?.barberName || '').trim(),
        status: normalizedStatus,
        googleCalendarEventId: String(request?.googleCalendarEventId || '').trim()
      };
    })
    .filter(Boolean);
}

module.exports = {
  getBookingRange,
  buildLegacyBookingId,
  getServiceDurationMap,
  normalizeBookingRequests,
  pruneExpiredBookings,
  getStartOfTodayTimestamp
};
