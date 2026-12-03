const dayPickerEl = document.getElementById('day-picker');
const dayCalendarEl = document.getElementById('day-calendar');
const servicePickerEl = document.getElementById('service-picker');
const serviceDetailsEl = document.getElementById('service-details');
const barberSelectionEl = document.getElementById('barber-selection');
const barberPickerWrapEl = document.getElementById('barber-picker-wrap');
const barberPickerEl = document.getElementById('barber-picker');
const barberDetailsEl = document.getElementById('barber-details');
const barberProfileEl = document.getElementById('barber-profile');
const barberProfilePhotoEl = document.getElementById('barber-profile-photo');
const barberProfileNameEl = document.getElementById('barber-profile-name');
const selectedDayLabelEl = document.getElementById('selected-day-label');
const slotsEl = document.getElementById('slots');
const bookingFormEl = document.getElementById('booking-form');
const selectedSlotEl = document.getElementById('selected-slot');
const statusEl = document.getElementById('status');
const sendVerificationCodeBtnEl = document.getElementById('send-verification-code');
const verificationCodeEl = document.getElementById('verification-code');
const phoneEl = document.getElementById('phone');
const emailEl = document.getElementById('email');
const phoneLabelEl = phoneEl ? document.querySelector('label[for="phone"]') : null;
const emailLabelEl = emailEl ? document.querySelector('label[for="email"]') : null;
const phoneInput = typeof window.createInternationalPhoneInput === 'function'
  ? window.createInternationalPhoneInput(phoneEl)
  : null;
const turnstileWidgetEl = document.getElementById('turnstile-widget');
const openBookingBtnEl = document.getElementById('open-booking-btn');
const bookingModalEl = document.getElementById('booking-modal');
const closeBookingEls = document.querySelectorAll('[data-close-booking]');
const openTermsPopupEl = document.getElementById('open-terms-popup');
const termsModalEl = document.getElementById('terms-modal');
const closeTermsEls = document.querySelectorAll('[data-close-terms]');

const stepBarberEl = document.getElementById('step-barber');
const stepDayEl = document.getElementById('step-day');
const stepSlotEl = document.getElementById('step-slot');
const stepFormEl = document.getElementById('step-form');

function scrollToStep(element) {
  if (!element || element.hidden) return;
  element.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateBookingSteps({ shouldScroll = false } = {}) {
  const hasService = Boolean(selectedServiceId);
  const hasBarber = Boolean(selectedBarberId);
  const hasDay = Boolean(dayPickerEl.value);
  const hasSlot = Boolean(selectedSlot);
  const shouldShowBarberStep = hasService && barbers.length > 1;

  stepBarberEl.hidden = !shouldShowBarberStep;
  stepDayEl.hidden = !hasService || !hasBarber;
  stepSlotEl.hidden = !hasService || !hasBarber || !hasDay;
  stepFormEl.hidden = !hasSlot;

  if (!shouldScroll) return;

  if (hasSlot) {
    scrollToStep(stepFormEl);
    return;
  }

  if (hasDay) {
    scrollToStep(stepSlotEl);
    return;
  }

  if (hasBarber) {
    scrollToStep(stepDayEl);
    return;
  }

  if (hasService) {
    if (shouldShowBarberStep) {
      scrollToStep(stepBarberEl);
      return;
    }

    if (hasBarber) {
      scrollToStep(stepDayEl);
    }
  }
}

let allSlots = [];
let services = [];
let barbers = [];
let selectedSlot = null;
let selectedServiceId = '';
let selectedBarberId = '';
let availableDayKeys = new Set();
let dayCalendarMonth = new Date();
const BUSINESS_REGISTRY_ID = '__business_registry__';
let turnstileWidgetId = null;
let turnstileToken = '';

function resolveBusinessId() {
  const queryValue = new URLSearchParams(window.location.search).get('business_id');
  const normalized = String(queryValue || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .slice(0, 64);
  return normalized || BUSINESS_REGISTRY_ID;
}

const businessId = resolveBusinessId();

function apiUrl(path) {
  const url = new URL(path, window.location.origin);
  url.searchParams.set('business_id', businessId);
  return `${url.pathname}${url.search}`;
}

function initTurnstile() {
  if (!turnstileWidgetEl || !window.turnstile) return;
  turnstileWidgetId = window.turnstile.render('#turnstile-widget', {
    sitekey: window.TURNSTILE_SITE_KEY || '1x00000000000000000000AA',
    callback: (token) => {
      turnstileToken = token || '';
    },
    'expired-callback': () => {
      turnstileToken = '';
    },
    'error-callback': () => {
      turnstileToken = '';
    }
  });
}

function getSlotDayKey(slot) {
  if (slot?.dayKey) {
    return String(slot.dayKey);
  }
  return String(slot?.start || '').slice(0, 10);
}

function formatMoney(value) {
  return `${Number(value || 0).toFixed(2)}€`;
}

function selectedService() {
  return services.find((service) => service.id === selectedServiceId) || null;
}

function selectedBarber() {
  return barbers.find((barber) => barber.id === selectedBarberId) || null;
}

function formatDay(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: '2-digit',
    month: 'long'
  });
}

function formatMonthYear(date) {
  return date.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
}

function enumerateDayKeys(startDayKey, endDayKey) {
  if (!startDayKey || !endDayKey) return [];
  const [startY, startM, startD] = startDayKey.split('-').map(Number);
  const [endY, endM, endD] = endDayKey.split('-').map(Number);
  const current = new Date(startY, startM - 1, startD);
  const end = new Date(endY, endM - 1, endD);
  const keys = [];

  while (current <= end) {
    const key = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
    keys.push(key);
    current.setDate(current.getDate() + 1);
  }

  return keys;
}

function formatSlotLabel(slot) {
  const start = new Date(slot.start);
  const end = new Date(slot.end);
  return `${start.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })} — ${end.toLocaleTimeString(
    'pt-PT',
    { hour: '2-digit', minute: '2-digit' }
  )}`;
}

function formatSlotStartLabel(slot) {
  const start = new Date(slot.start);
  return start.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

function createSlotBlock(slot) {
  const isSelected = selectedSlot?.start === slot.start;

  return `
    <button type="button" class="slot-block" data-slot-start="${slot.start}" aria-pressed="${isSelected}">
      <p class="slot-time">${formatSlotStartLabel(slot)}</p>
      <p class="slot-service">Disponível</p>
    </button>
  `;
}

function attachSlotEvents() {
  slotsEl.querySelectorAll('[data-slot-start]').forEach((button) => {
    button.addEventListener('click', () => {
      const slotStart = button.dataset.slotStart;
      selectedSlot = allSlots.find((slot) => slot.start === slotStart) || null;

      if (!selectedSlot) {
        selectedSlotEl.value = '';
        return;
      }

      selectedSlotEl.value = `${formatDay(getSlotDayKey(selectedSlot))} ${formatSlotLabel(selectedSlot)}`;
      renderSelectedDay();
      updateBookingSteps({ shouldScroll: true });
    });
  });
}

function renderSelectedDay() {
  const selectedDay = dayPickerEl.value;
  if (!selectedDay) {
    slotsEl.innerHTML = '<p>Escolhe um dia no calendário para ver horários livres.</p>';
    selectedDayLabelEl.textContent = 'Nenhum dia selecionado';
    updateBookingSteps();
    return;
  }

  const daySlots = allSlots
    .filter((slot) => getSlotDayKey(slot) === selectedDay)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  selectedDayLabelEl.textContent = formatDay(selectedDay);

  if (!daySlots.length) {
    slotsEl.innerHTML = '<p>Não existem horários livres para este dia.</p>';
    updateBookingSteps();
    return;
  }

  slotsEl.innerHTML = `<div class="slot-grid">${daySlots.map(createSlotBlock).join('')}</div>`;
  attachSlotEvents();
  updateBookingSteps();
}

function setupDayPicker(slots) {
  if (!slots.length) {
    availableDayKeys = new Set();
    dayPickerEl.value = '';
    dayPickerEl.disabled = true;
    selectedDayLabelEl.textContent = 'Sem horários publicados';
    selectedSlot = null;
    selectedSlotEl.value = '';
    slotsEl.innerHTML = '<p>Ainda não há marcações publicadas para os próximos dias.</p>';
    renderDayCalendar();
    updateBookingSteps();
    return;
  }

  const dayKeys = [...new Set(slots.map(getSlotDayKey))].sort();
  availableDayKeys = new Set(dayKeys);
  dayPickerEl.disabled = false;
  const todayKey = new Date().toISOString().slice(0, 10);
  dayPickerEl.min = todayKey > dayKeys[0] ? todayKey : dayKeys[0];
  dayPickerEl.max = dayKeys[dayKeys.length - 1];

  const currentValue = dayPickerEl.value;
  const defaultDay = dayKeys.find((dayKey) => dayKey >= dayPickerEl.min) || dayKeys[0];
  dayPickerEl.value = dayKeys.includes(currentValue) && currentValue >= dayPickerEl.min ? currentValue : defaultDay;
  if (dayPickerEl.value) {
    const [year, month] = dayPickerEl.value.split('-').map(Number);
    dayCalendarMonth = new Date(year, month - 1, 1);
  }
  renderDayCalendar();

  if (selectedSlot && getSlotDayKey(selectedSlot) !== dayPickerEl.value) {
    selectedSlot = null;
    selectedSlotEl.value = '';
  }

  renderSelectedDay();
}

function renderDayCalendar() {
  if (!dayCalendarEl) return;
  const year = dayCalendarMonth.getFullYear();
  const month = dayCalendarMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const totalDays = lastDay.getDate();
  const todayKey = new Date().toISOString().slice(0, 10);
  const minDay = dayPickerEl.min || todayKey;
  const maxDay = dayPickerEl.max || '9999-12-31';
  const selectedDay = dayPickerEl.value;

  const dayButtons = [];
  for (let i = 0; i < startWeekday; i += 1) {
    dayButtons.push('<span class="day-cell day-cell-empty"></span>');
  }

  for (let day = 1; day <= totalDays; day += 1) {
    const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isOutOfRange = dayKey < minDay || dayKey > maxDay;
    const isUnavailable = !availableDayKeys.has(dayKey) || isOutOfRange;
    const isSelected = selectedDay === dayKey;
    dayButtons.push(`
      <button
        type="button"
        class="day-cell ${isUnavailable ? 'is-unavailable' : 'is-available'} ${isSelected ? 'is-selected' : ''}"
        data-day-key="${dayKey}"
        ${isUnavailable ? 'disabled' : ''}
      >
        ${day}
      </button>
    `);
  }

  dayCalendarEl.innerHTML = `
    <div class="day-calendar-header">
      <button type="button" class="day-calendar-nav" data-cal-nav="prev" aria-label="Mês anterior">‹</button>
      <p>${formatMonthYear(dayCalendarMonth)}</p>
      <button type="button" class="day-calendar-nav" data-cal-nav="next" aria-label="Próximo mês">›</button>
    </div>
    <div class="day-calendar-weekdays">
      <span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span>
    </div>
    <div class="day-calendar-grid">${dayButtons.join('')}</div>
  `;

  dayCalendarEl.querySelectorAll('[data-day-key]').forEach((button) => {
    button.addEventListener('click', () => {
      dayPickerEl.value = button.dataset.dayKey;
      if (selectedSlot && getSlotDayKey(selectedSlot) !== dayPickerEl.value) {
        selectedSlot = null;
        selectedSlotEl.value = '';
      }
      renderSelectedDay();
      renderDayCalendar();
      updateBookingSteps({ shouldScroll: true });
    });
  });

  dayCalendarEl.querySelectorAll('[data-cal-nav]').forEach((button) => {
    button.addEventListener('click', () => {
      const nextMonth = new Date(dayCalendarMonth);
      nextMonth.setMonth(dayCalendarMonth.getMonth() + (button.dataset.calNav === 'next' ? 1 : -1));
      dayCalendarMonth = nextMonth;
      renderDayCalendar();
    });
  });
}

function renderServicePicker() {
  if (!services.length) {
    servicePickerEl.innerHTML = '<option value="">Sem serviços</option>';
    servicePickerEl.disabled = true;
    serviceDetailsEl.textContent = 'Não existem serviços publicados.';
    selectedServiceId = '';
    return;
  }

  servicePickerEl.innerHTML = [
    '<option value="">Escolhe um serviço</option>',
    ...services.map((service) => `<option value="${service.id}">${service.name}</option>`)
  ].join('');
  servicePickerEl.disabled = false;

  if (!services.some((service) => service.id === selectedServiceId)) {
    selectedServiceId = '';
  }
  servicePickerEl.value = selectedServiceId;

  const service = selectedService();
  serviceDetailsEl.textContent = service
    ? formatMoney(service.price)
    : 'Seleciona um serviço para continuar.';
}

function renderBarberPicker() {
  if (!barbers.length) {
    barberSelectionEl.hidden = true;
    barberPickerWrapEl.hidden = true;
    barberPickerEl.innerHTML = '<option value="">Sem barbeiros</option>';
    barberPickerEl.disabled = true;
    barberDetailsEl.textContent = '';
    barberProfileEl.hidden = true;
    barberProfilePhotoEl.removeAttribute('src');
    barberProfileNameEl.textContent = '';
    selectedBarberId = '';
    return;
  }

  const hidePicker = barbers.length <= 1;

  if (hidePicker) {
    selectedBarberId = barbers[0].id;
    barberPickerEl.innerHTML = `<option value="${selectedBarberId}">${barbers[0].name}</option>`;
  } else {
    if (!barbers.some((barber) => barber.id === selectedBarberId)) {
      selectedBarberId = '';
    }

    barberPickerEl.innerHTML = [
      '<option value="">Escolhe um barbeiro</option>',
      ...barbers.map((barber) => `<option value="${barber.id}">${barber.name}</option>`)
    ].join('');
  }

  barberPickerEl.value = selectedBarberId;
  barberSelectionEl.hidden = hidePicker;
  barberPickerWrapEl.hidden = hidePicker;
  barberPickerEl.disabled = hidePicker;
  const barber = selectedBarber();
  barberDetailsEl.textContent = barber?.name || '';

  const hasPhoto = Boolean(barber?.photo);
  barberProfileEl.hidden = !barber || hidePicker;
  barberProfilePhotoEl.src = hasPhoto ? barber.photo : 'https://via.placeholder.com/96x96?text=Barbeiro';
  barberProfileNameEl.textContent = barber?.name || '';
}

async function loadAvailability() {
  const availabilityResponse = await fetch(apiUrl('/api/availability'));
  const availabilityData = await availabilityResponse.json();
  services = Array.isArray(availabilityData?.config?.services) ? availabilityData.config.services : [];
  barbers = Array.isArray(availabilityData?.config?.barbers) ? availabilityData.config.barbers : [];
  renderServicePicker();
  renderBarberPicker();

  if (!selectedServiceId || !selectedBarberId) {
    allSlots = [];
    setupDayPicker([]);
    return;
  }

  const response = await fetch(`${apiUrl('/api/slots')}&serviceId=${encodeURIComponent(selectedServiceId)}&barberId=${encodeURIComponent(selectedBarberId)}`);
  const slots = await response.json();
  allSlots = Array.isArray(slots) ? slots : [];
  setupDayPicker(allSlots);
}

barberPickerEl.addEventListener('change', async () => {
  selectedBarberId = barberPickerEl.value;
  selectedSlot = null;
  selectedSlotEl.value = '';
  await loadAvailability();
  updateBookingSteps({ shouldScroll: true });
});

servicePickerEl.addEventListener('change', async () => {
  selectedServiceId = servicePickerEl.value;
  selectedBarberId = barbers.length <= 1 ? (barbers[0]?.id || '') : '';
  dayPickerEl.value = '';
  selectedSlot = null;
  selectedSlotEl.value = '';
  await loadAvailability();
  updateBookingSteps({ shouldScroll: true });
});

dayPickerEl.addEventListener('change', () => {
  if (dayPickerEl.value && !availableDayKeys.has(dayPickerEl.value)) {
    dayPickerEl.value = availableDayKeys.size ? [...availableDayKeys][0] : '';
  }
  if (dayPickerEl.value) {
    const [year, month] = dayPickerEl.value.split('-').map(Number);
    dayCalendarMonth = new Date(year, month - 1, 1);
  }
  if (selectedSlot && getSlotDayKey(selectedSlot) !== dayPickerEl.value) {
    selectedSlot = null;
    selectedSlotEl.value = '';
  }
  renderSelectedDay();
  renderDayCalendar();
  updateBookingSteps({ shouldScroll: true });
});

bookingFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!selectedServiceId) {
    statusEl.textContent = 'Escolhe um serviço.';
    return;
  }

  if (!selectedBarberId) {
    statusEl.textContent = 'Escolhe um barbeiro.';
    return;
  }

  if (!selectedSlot) {
    statusEl.textContent = 'Seleciona primeiro um bloco horário.';
    return;
  }

  statusEl.textContent = 'A confirmar marcação...';

  const formData = new FormData(bookingFormEl);
  const payload = {
    name: formData.get('name'),
    phone: (phoneInput && phoneInput.getValue()) || formData.get('phone'),
    email: formData.get('email'),
    acceptTerms: formData.get('acceptTerms') === 'on',
    verificationCode: formData.get('verificationCode'),
    verificationChannel: getVerificationChannel(),
    slotStart: selectedSlot.start,
    serviceId: selectedServiceId,
    barberId: selectedBarberId,
    businessId
  };

  const response = await fetch(apiUrl('/api/booking-requests'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  if (!response.ok) {
    statusEl.textContent = data.error || 'Erro ao submeter pedido.';
    return;
  }

  statusEl.textContent = data.message;
  bookingFormEl.reset();
  if (phoneInput) phoneInput.reset();
  selectedSlot = null;
  selectedSlotEl.value = '';
  await loadAvailability();
  updateBookingSteps();
});

function getVerificationChannel() {
  return String(window.BOOKING_NOTIFICATION_CHANNEL || sendVerificationCodeBtnEl?.dataset.verificationChannel || 'whatsapp').toLowerCase() === 'email'
    ? 'email'
    : 'whatsapp';
}

function applyVerificationChannelRequirements() {
  const isEmailVerification = getVerificationChannel() === 'email';

  if (phoneEl) phoneEl.required = !isEmailVerification;
  if (emailEl) emailEl.required = isEmailVerification;
  if (phoneLabelEl) phoneLabelEl.textContent = isEmailVerification ? 'Telefone (opcional)' : 'Telefone';
  if (emailLabelEl) {
    emailLabelEl.textContent = isEmailVerification
      ? 'E-mail'
      : 'E-mail (opcional)';
  }
}

function buildVerificationPayload({ requireEmail = false, requirePhone = true } = {}) {
  const phone = String((phoneInput && phoneInput.getValue()) || (phoneEl && phoneEl.value) || '').trim();
  const email = String(emailEl?.value || '').trim();

  if (requirePhone && !phone) {
    statusEl.textContent = 'Preenche o telefone antes de pedir o código.';
    return null;
  }

  if (requireEmail && !email) {
    statusEl.textContent = 'Preenche o email antes de pedir o código.';
    return null;
  }

  if (!turnstileToken) {
    statusEl.textContent = 'Conclui primeiro a verificação anti-bot.';
    return null;
  }

  return { phone, email, turnstileToken, businessId };
}

async function requestVerificationCode(endpoint, payload) {
  sendVerificationCodeBtnEl.disabled = true;
  statusEl.textContent = 'A enviar código...';
  try {
    const response = await fetch(apiUrl(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      statusEl.textContent = data.error || 'Falha ao enviar código.';
      return;
    }
    statusEl.textContent = data.message || 'Código enviado.';
    verificationCodeEl?.focus();
  } finally {
    sendVerificationCodeBtnEl.disabled = false;
    if (window.turnstile && turnstileWidgetId !== null) {
      window.turnstile.reset(turnstileWidgetId);
      turnstileToken = '';
    }
  }
}

async function sendVerificationCodeByWhatsApp() {
  const payload = buildVerificationPayload({ requirePhone: true });
  if (!payload) return;

  await requestVerificationCode('/api/booking-verification/send-code', payload);
}

async function sendVerificationCodeByEmail() {
  const payload = buildVerificationPayload({ requireEmail: true, requirePhone: false });
  if (!payload) return;

  await requestVerificationCode('/api/booking-verification/send-email-code', payload);
}

sendVerificationCodeBtnEl?.addEventListener('click', async () => {
  if (getVerificationChannel() === 'email') {
    await sendVerificationCodeByEmail();
    return;
  }

  await sendVerificationCodeByWhatsApp();
});

window.bookingVerification = {
  sendVerificationCodeByWhatsApp,
  sendVerificationCodeByEmail
};

applyVerificationChannelRequirements();

loadAvailability().then(() => updateBookingSteps());
if (window.turnstile) {
  initTurnstile();
} else {
  window.addEventListener('load', initTurnstile);
}

setInterval(() => {
  loadAvailability();
}, 60 * 1000);

function openBookingModal() {
  if (!bookingModalEl) return;
  updateBookingSteps();
  bookingModalEl.classList.remove('hidden');
  bookingModalEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
}

function closeBookingModal() {
  if (!bookingModalEl) return;
  bookingModalEl.classList.add('hidden');
  bookingModalEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('no-scroll');
}

function openTermsModal() {
  if (!termsModalEl) return;
  termsModalEl.classList.remove('hidden');
  termsModalEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
}

function closeTermsModal() {
  if (!termsModalEl) return;
  termsModalEl.classList.add('hidden');
  termsModalEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('no-scroll');
}

if (openBookingBtnEl && bookingModalEl) {
  openBookingBtnEl.addEventListener('click', openBookingModal);
}

closeBookingEls.forEach((closeEl) => {
  closeEl.addEventListener('click', closeBookingModal);
});

if (openTermsPopupEl && termsModalEl) {
  openTermsPopupEl.addEventListener('click', openTermsModal);
}

closeTermsEls.forEach((closeEl) => {
  closeEl.addEventListener('click', closeTermsModal);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeBookingModal();
    closeTermsModal();
  }
});
