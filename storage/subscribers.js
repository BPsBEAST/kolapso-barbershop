function upsertSubscriber(store, customer = {}) {
  if (!store || !Array.isArray(store.subscribers)) return;

  const phone = String(customer.phone || '').trim();
  if (!phone) return;

  const name = String(customer.name || '').trim();
  const email = String(customer.email ?? '').trim();

  const existingIndex = store.subscribers.findIndex((subscriber) => String(subscriber?.phone || '').trim() === phone);
  if (existingIndex === -1) {
    store.subscribers.push({
      id: phone,
      name,
      phone,
      email: email
    });
    return;
  }

  const existingSubscriber = store.subscribers[existingIndex] || {};
  const existingEmail = String(existingSubscriber.email ?? '').trim();

  store.subscribers[existingIndex] = {
    ...existingSubscriber,
    id: phone,
    phone,
    name: name || String(existingSubscriber.name || '').trim(),
    email: email || existingEmail
  };
}

function enrichSubscribersEmailFromBookings(subscribers = [], bookingRequests = []) {
  const emailByPhone = new Map();

  (Array.isArray(bookingRequests) ? bookingRequests : []).forEach((request) => {
    const phone = String(request?.phone || '').trim();
    if (!phone) return;

    const email = String(request?.email || '').trim();
    if (!email) return;

    if (!emailByPhone.has(phone)) {
      emailByPhone.set(phone, email);
    }
  });

  return (Array.isArray(subscribers) ? subscribers : []).map((subscriber) => {
    const phone = String(subscriber?.phone || '').trim();
    const currentEmail = String(subscriber?.email || '').trim();
    if (!phone || currentEmail) return subscriber;

    const recoveredEmail = emailByPhone.get(phone);
    if (!recoveredEmail) return subscriber;

    return {
      ...subscriber,
      email: recoveredEmail
    };
  });
}

function normalizeSubscribers(subscribers = []) {
  if (!Array.isArray(subscribers)) return [];

  const normalized = [];
  const byPhone = new Map();

  subscribers.forEach((subscriber) => {
    const phone = String(subscriber?.phone || '').trim();
    if (!phone) return;

    const name = String(subscriber?.name || '').trim();
    const email = String(subscriber?.email ?? '').trim();

    const current = {
      ...subscriber,
      id: phone,
      phone,
      name,
      email: email
    };

    if (!byPhone.has(phone)) {
      byPhone.set(phone, normalized.length);
      normalized.push(current);
      return;
    }

    const index = byPhone.get(phone);
    const existing = normalized[index];
    const existingEmail = String(existing?.email || '').trim();
    const existingName = String(existing?.name || '').trim();
    const mergedName = name || existingName;
    const mergedEmail = email || existingEmail;

    normalized[index] = {
      ...existing,
      ...current,
      name: mergedName,
      email: mergedEmail
    };
  });

  return normalized;
}

module.exports = { upsertSubscriber, normalizeSubscribers, enrichSubscribersEmailFromBookings };
