const loadDashboardBtn = document.getElementById('load-dashboard');
const logoutAdminBtn = document.getElementById('logout-admin');
const passwordEl = document.getElementById('password');
const authStatusEl = document.getElementById('auth-status');
const adminContentEl = document.getElementById('admin-content');
const authCardEl = document.getElementById('auth-card');
const configFormEl = document.getElementById('config-form');
const configStatusEl = document.getElementById('config-status');
const weeklyScheduleListEl = document.getElementById('weekly-schedule-list');
const closuresListEl = document.getElementById('closures-list');
const servicesListEl = document.getElementById('services-list');
const breaksListEl = document.getElementById('breaks-list');
const addServiceBtn = document.getElementById('add-service');
const addBreakBtn = document.getElementById('add-break');
const addClosureBtn = document.getElementById('add-closure');
const addBarberBtn = document.getElementById('add-barber');
const barbersListEl = document.getElementById('barbers-list');
const barberNameEl = document.getElementById('barber-name');
const barberPhotoUploadEl = document.getElementById('barber-photo-upload');
const barberPhotoPreviewEl = document.getElementById('barber-photo-preview');
const manualPhoneEl = document.getElementById('manual-phone');
const manualEmailEl = document.getElementById('manual-email');
const manualPhoneLabelEl = document.querySelector('label[for="manual-phone"]');
const manualEmailLabelEl = document.querySelector('label[for="manual-email"]');
const manualPhoneInput = typeof window.createInternationalPhoneInput === 'function'
  ? window.createInternationalPhoneInput(manualPhoneEl)
  : null;

const manualFormEl = document.getElementById('manual-form');
const manualBarberEl = document.getElementById('manual-barber');
const manualServiceEl = document.getElementById('manual-service');
const manualServiceDetailsEl = document.getElementById('manual-service-details');
const manualDayEl = document.getElementById('manual-day');
const manualDayCalendarEl = document.getElementById('manual-day-calendar');
const manualSelectedDayLabelEl = document.getElementById('manual-selected-day-label');
const manualSelectedSlotEl = document.getElementById('manual-slot-selected');
const manualSlotsEl = document.getElementById('manual-slots');
const manualStatusEl = document.getElementById('manual-status');
const requestsDayFilterEl = document.getElementById('requests-day-filter');
const requestsEl = document.getElementById('requests');

const weekdays = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' }
];

let dashboardData = null;
let currentBarbers = [];
let selectedConfigBarberId = '';
let manualSelectedSlot = null;
let manualAllSlots = [];
let manualAvailableDayKeys = new Set();
let manualCalendarMonth = new Date();
let manualSelectedServiceId = '';
let manualSelectedBarberId = '';
let dashboardRefreshTimer = null;
let isConfigDirty = false;
let isManualFormDirty = false;
const BUSINESS_REGISTRY_ID = '__business_registry__';
const ADMIN_PASSWORD_STORAGE_KEY = 'admin_password';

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

function getAdminHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-admin-password': passwordEl.value,
    'x-business-id': businessId
  };
}

function shouldPauseAutoRefresh() {
  const activeEl = document.activeElement;
  const isEditingFormField = Boolean(
    activeEl && ((configFormEl && configFormEl.contains(activeEl)) || (manualFormEl && manualFormEl.contains(activeEl)))
  );
  return isConfigDirty || isManualFormDirty || isEditingFormField;
}

async function fetchJsonSafely(url, options = {}) {
  const response = await fetch(url, options);
  let data = null;

  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  return {
    response,
    data: data && typeof data === 'object' ? data : {}
  };
}

function createDefaultWeeklySchedule() {
  return weekdays.map((weekday) => ({
    weekday: weekday.value,
    enabled: weekday.value >= 1 && weekday.value <= 5,
    openTime: '09:00',
    closeTime: '18:00'
  }));
}

function createDefaultBarber(index = 1) {
  return {
    id: `barbeiro-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    name: `Barbeiro ${index}`,
    photo: '',
    photoPublicId: '',
    weeklySchedule: createDefaultWeeklySchedule()
  };
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatMoney(value) {
  return `${Number(value || 0).toFixed(2)}€`;
}

function getSlotDayKey(slot) {
  if (slot?.dayKey) {
    return String(slot.dayKey);
  }
  return String(slot?.start || '').slice(0, 10);
}

function formatDay(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('pt-PT', { weekday: 'long', day: '2-digit', month: 'long' });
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
  return `${start.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })} — ${end.toLocaleTimeString('pt-PT', {
    hour: '2-digit', minute: '2-digit'
  })}`;
}

function formatSlotStartLabel(slot) {
  const start = new Date(slot.start);
  return start.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

function setAuthenticatedState(isAuthenticated) {
  adminContentEl.hidden = !isAuthenticated;
  loadDashboardBtn.hidden = isAuthenticated;
  logoutAdminBtn.hidden = !isAuthenticated;
  authCardEl.classList.toggle('is-authenticated', isAuthenticated);
}

function logoutAdmin() {
  window.localStorage.removeItem(ADMIN_PASSWORD_STORAGE_KEY);
  passwordEl.value = '';
  dashboardData = null;
  currentBarbers = [];
  selectedConfigBarberId = '';
  manualSelectedSlot = null;
  manualAllSlots = [];
  manualSelectedServiceId = '';
  manualSelectedBarberId = '';
  if (dashboardRefreshTimer) {
    window.clearInterval(dashboardRefreshTimer);
    dashboardRefreshTimer = null;
  }
  authStatusEl.textContent = 'Sessão terminada.';
  configStatusEl.textContent = '';
  manualStatusEl.textContent = '';
  requestsEl.innerHTML = '';
  setAuthenticatedState(false);
}

function scheduleRowTemplate(entry = {}) {
  return `
    <div class="list-row weekday-schedule-row ${entry.enabled ? '' : 'is-disabled'}" data-weekday-row="${entry.weekday}">
      <label class="weekday-item weekday-name">
        <input type="checkbox" data-weekday-enabled ${entry.enabled ? 'checked' : ''} />
        ${weekdays.find((weekday) => weekday.value === entry.weekday)?.label || 'Dia'}
      </label>
      <input type="time" data-weekday-open value="${entry.openTime || '09:00'}" ${entry.enabled ? '' : 'disabled'} />
      <span class="list-separator">—</span>
      <input type="time" data-weekday-close value="${entry.closeTime || '18:00'}" ${entry.enabled ? '' : 'disabled'} />
    </div>
  `;
}

function renderWeeklySchedule(schedule = []) {
  const byWeekday = new Map((Array.isArray(schedule) ? schedule : []).map((entry) => [Number(entry.weekday), entry]));
  const mergedSchedule = weekdays.map((weekday) => ({
    weekday: weekday.value,
    enabled: Boolean(byWeekday.get(weekday.value)?.enabled),
    openTime: byWeekday.get(weekday.value)?.openTime || '09:00',
    closeTime: byWeekday.get(weekday.value)?.closeTime || '18:00'
  }));

  weeklyScheduleListEl.innerHTML = mergedSchedule.map((entry) => scheduleRowTemplate(entry)).join('');
  weeklyScheduleListEl.querySelectorAll('[data-weekday-enabled]').forEach((toggle) => {
    toggle.addEventListener('change', () => {
      const row = toggle.closest('[data-weekday-row]');
      if (!row) return;
      row.querySelectorAll('[data-weekday-open], [data-weekday-close]').forEach((input) => {
        input.disabled = !toggle.checked;
      });
      row.classList.toggle('is-disabled', !toggle.checked);
    });
  });
}

function parseWeeklyScheduleInput() {
  return [...weeklyScheduleListEl.querySelectorAll('[data-weekday-row]')].map((row) => ({
    weekday: Number(row.dataset.weekdayRow),
    enabled: row.querySelector('[data-weekday-enabled]')?.checked || false,
    openTime: row.querySelector('[data-weekday-open]')?.value || '09:00',
    closeTime: row.querySelector('[data-weekday-close]')?.value || '18:00'
  }));
}

function serviceRowTemplate(service = {}) {
  return `
    <div class="list-row service-row">
      <input type="text" placeholder="Nome (ex: Cabelo)" data-service-name value="${service.name || ''}" />
      <input type="number" min="0" step="0.01" placeholder="Preço" data-service-price value="${service.price ?? ''}" />
      <input type="number" min="5" step="5" placeholder="Duração (min)" data-service-duration value="${service.durationMinutes ?? ''}" />
      <button type="button" class="icon-button danger" data-remove-row aria-label="Remover linha">×</button>
    </div>
  `;
}

function barberTargetOptions(selectedBarberIds = []) {
  const normalized = Array.isArray(selectedBarberIds) ? selectedBarberIds.map(String) : [];
  const options = [];
  currentBarbers.forEach((barber) => {
    const selected = normalized.includes(barber.id);
    options.push(`<label><input type="checkbox" data-target-checkbox value="${barber.id}" ${selected ? 'checked' : ''}/> ${barber.name}</label>`);
  });
  return `<div class="target-checklist">${options.join('')}</div>`;
}

function breakRowTemplate(period = {}) {
  return `
    <div class="list-row break-row">
      <input type="time" data-break-start value="${period.start || ''}" />
      <span class="list-separator">—</span>
      <input type="time" data-break-end value="${period.end || ''}" />
      <div data-break-barbers>${barberTargetOptions(period.barberIds || [])}</div>
      <button type="button" class="icon-button danger" data-remove-row aria-label="Remover linha">×</button>
    </div>
  `;
}

function closureRowTemplate(closure = {}) {
  const fullDay = closure.fullDay !== false;
  return `
    <div class="list-row closure-row">
      <input type="date" data-closure-date value="${closure.date || ''}" />
      <select data-closure-mode>
        <option value="full" ${fullDay ? 'selected' : ''}>Dia todo</option>
        <option value="partial" ${fullDay ? '' : 'selected'}>Algumas horas</option>
      </select>
      <input type="time" data-closure-start value="${fullDay ? '' : closure.start || ''}" ${fullDay ? 'disabled' : ''} />
      <span class="list-separator">—</span>
      <input type="time" data-closure-end value="${fullDay ? '' : closure.end || ''}" ${fullDay ? 'disabled' : ''} />
      <div data-closure-barbers>${barberTargetOptions(closure.barberIds || [])}</div>
      <button type="button" class="icon-button danger" data-remove-row aria-label="Remover linha">×</button>
    </div>
  `;
}

function attachRemoveRowEvents(root) {
  root.querySelectorAll('[data-remove-row]').forEach((button) => {
    button.addEventListener('click', () => {
      button.closest('.list-row')?.remove();
    });
  });
}

function addServiceRow(service = {}) {
  servicesListEl.insertAdjacentHTML('beforeend', serviceRowTemplate(service));
  attachRemoveRowEvents(servicesListEl);
}

function addBreakRow(period = {}) {
  breaksListEl.insertAdjacentHTML('beforeend', breakRowTemplate(period));
  attachRemoveRowEvents(breaksListEl);
}

function attachClosureModeEvents() {
  closuresListEl.querySelectorAll('.closure-row').forEach((row) => {
    const modeEl = row.querySelector('[data-closure-mode]');
    const startEl = row.querySelector('[data-closure-start]');
    const endEl = row.querySelector('[data-closure-end]');
    modeEl.onchange = () => {
      const partial = modeEl.value === 'partial';
      startEl.disabled = !partial;
      endEl.disabled = !partial;
      if (!partial) {
        startEl.value = '';
        endEl.value = '';
      }
    };
  });
}

function addClosureRow(closure = {}) {
  closuresListEl.insertAdjacentHTML('beforeend', closureRowTemplate(closure));
  attachRemoveRowEvents(closuresListEl);
  attachClosureModeEvents();
}

function parseServicesInput() {
  return [...servicesListEl.querySelectorAll('.service-row')]
    .map((row) => {
      const name = row.querySelector('[data-service-name]')?.value.trim() || '';
      const price = Number(row.querySelector('[data-service-price]')?.value);
      const durationMinutes = Number(row.querySelector('[data-service-duration]')?.value);
      if (!name) return null;
      return { id: slugify(name), name, price, durationMinutes };
    })
    .filter(Boolean);
}

function getSelectedTargets(containerEl) {
  if (!containerEl) return currentBarbers.map((barber) => barber.id);
  const selected = [...containerEl.querySelectorAll('[data-target-checkbox]:checked')].map((checkbox) => checkbox.value);
  return selected.length ? selected : currentBarbers.map((barber) => barber.id);
}

function parseBreaksInput() {
  return [...breaksListEl.querySelectorAll('.break-row')]
    .map((row) => {
      const start = row.querySelector('[data-break-start]')?.value;
      const end = row.querySelector('[data-break-end]')?.value;
      if (!start || !end) return null;
      return {
        start,
        end,
        barberIds: getSelectedTargets(row.querySelector('[data-break-barbers]'))
      };
    })
    .filter(Boolean);
}

function parseClosuresInput() {
  return [...closuresListEl.querySelectorAll('.closure-row')]
    .map((row) => {
      const date = row.querySelector('[data-closure-date]')?.value;
      const mode = row.querySelector('[data-closure-mode]')?.value;
      const start = row.querySelector('[data-closure-start]')?.value;
      const end = row.querySelector('[data-closure-end]')?.value;
      if (!date) return null;

      const base = {
        date,
        barberIds: getSelectedTargets(row.querySelector('[data-closure-barbers]'))
      };

      if (mode === 'partial') {
        if (!start || !end) return null;
        return { ...base, fullDay: false, start, end };
      }

      return { ...base, fullDay: true, start: '', end: '' };
    })
    .filter(Boolean);
}

function renderBarberTabs() {
  barbersListEl.innerHTML = currentBarbers
    .map((barber) => `
      <button type="button" class="barber-tile ${barber.id === selectedConfigBarberId ? 'active' : ''}" data-barber-tile="${barber.id}">
        <img src="${barber.photo || 'https://via.placeholder.com/64x64?text=+'}" alt="${barber.name}" />
        <span>${barber.name}</span>
        ${currentBarbers.length > 1 ? `<strong data-remove-barber="${barber.id}">×</strong>` : ''}
      </button>
    `)
    .join('');

  barbersListEl.querySelectorAll('[data-barber-tile]').forEach((button) => {
    button.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('[data-remove-barber]');
      if (removeBtn) return;
      saveSelectedBarberDraft();
      selectedConfigBarberId = button.dataset.barberTile;
      renderSelectedBarberEditor();
      renderBarberTabs();
    });
  });

  barbersListEl.querySelectorAll('[data-remove-barber]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const barberId = button.dataset.removeBarber;
      if (currentBarbers.length <= 1) {
        configStatusEl.textContent = 'A barbearia precisa de pelo menos 1 barbeiro.';
        return;
      }
      currentBarbers = currentBarbers.filter((barber) => barber.id !== barberId);
      if (!currentBarbers.some((barber) => barber.id === selectedConfigBarberId)) {
        selectedConfigBarberId = currentBarbers[0].id;
      }
      renderBarberTabs();
      renderSelectedBarberEditor();
      updateTargetOptions();
      configStatusEl.textContent = 'Barbeiro removido (falta guardar configuração).';
    });
  });
}

function updateTargetOptions() {
  breaksListEl.querySelectorAll('[data-break-barbers]').forEach((containerEl) => {
    const selected = getSelectedTargets(containerEl);
    containerEl.innerHTML = barberTargetOptions(selected);
  });
  closuresListEl.querySelectorAll('[data-closure-barbers]').forEach((containerEl) => {
    const selected = getSelectedTargets(containerEl);
    containerEl.innerHTML = barberTargetOptions(selected);
  });
}

function getSelectedConfigBarber() {
  return currentBarbers.find((barber) => barber.id === selectedConfigBarberId) || currentBarbers[0] || null;
}

function renderSelectedBarberEditor() {
  const barber = getSelectedConfigBarber();
  if (!barber) return;
  barberNameEl.value = barber.name || '';
  barberPhotoPreviewEl.src = barber.photo || 'https://via.placeholder.com/88x88?text=+';
  renderWeeklySchedule(barber.weeklySchedule || createDefaultWeeklySchedule());
}

function saveSelectedBarberDraft() {
  const barber = getSelectedConfigBarber();
  if (!barber) return;
  barber.name = barberNameEl.value.trim() || barber.name;
  barber.photo = barberPhotoPreviewEl.src || '';
  barber.weeklySchedule = parseWeeklyScheduleInput();
}

function serializeBarbersForPayload() {
  saveSelectedBarberDraft();

  const breaks = parseBreaksInput();
  const breakMap = new Map(currentBarbers.map((barber) => [barber.id, []]));

  breaks.forEach((period) => {
    const targetBarbers = period.barberIds;

    targetBarbers.forEach((barberId) => {
      if (!breakMap.has(barberId)) return;
      breakMap.get(barberId).push({ start: period.start, end: period.end });
    });
  });

  return currentBarbers.map((barber, index) => ({
    id: barber.id,
    name: barber.name || `Barbeiro ${index + 1}`,
    photo: barber.photo || '',
    photoPublicId: barber.photoPublicId || '',
    weeklySchedule: Array.isArray(barber.weeklySchedule) ? barber.weeklySchedule : createDefaultWeeklySchedule(),
    breakPeriods: breakMap.get(barber.id) || []
  }));
}

function renderManualBarberOptions(barbers = []) {
  manualBarberEl.innerHTML = barbers.map((barber) => `<option value="${barber.id}">${barber.name}</option>`).join('');
  manualBarberEl.disabled = !barbers.length;
  if (!barbers.some((barber) => barber.id === manualSelectedBarberId)) {
    manualSelectedBarberId = barbers[0]?.id || '';
  }
  manualBarberEl.value = manualSelectedBarberId;
}

function renderManualServiceOptions(services = []) {
  manualServiceEl.innerHTML = services.map((service) => `<option value="${service.id}">${service.name}</option>`).join('');
  manualServiceEl.disabled = !services.length;
  if (!services.some((service) => service.id === manualSelectedServiceId)) {
    manualSelectedServiceId = services[0]?.id || '';
  }
  manualServiceEl.value = manualSelectedServiceId;
  const currentService = services.find((service) => service.id === manualSelectedServiceId);
  manualServiceDetailsEl.textContent = currentService ? `${formatMoney(currentService.price)} • ${currentService.durationMinutes} min` : '';
}

function createManualSlotBlock(slot) {
  const isSelected = manualSelectedSlot?.start === slot.start;
  return `
    <button type="button" class="slot-block" data-manual-slot-start="${slot.start}" aria-pressed="${isSelected}">
      <p class="slot-time">${formatSlotStartLabel(slot)}</p>
      <p class="slot-service">Disponível</p>
    </button>
  `;
}

function setupManualDayPicker() {
  if (!manualAllSlots.length) {
    manualAvailableDayKeys = new Set();
    manualDayEl.value = '';
    manualDayEl.disabled = true;
    manualSelectedDayLabelEl.textContent = 'Sem horários publicados';
    manualSelectedSlotEl.value = '';
    manualSelectedSlotEl.required = false;
    manualSlotsEl.innerHTML = '<p>Sem horários livres para marcação manual.</p>';
    renderManualDayCalendar();
    return;
  }

  const dayKeys = [...new Set(manualAllSlots.map(getSlotDayKey))].sort();
  manualAvailableDayKeys = new Set(dayKeys);
  manualDayEl.disabled = false;
  const todayKey = new Date().toISOString().slice(0, 10);
  manualDayEl.min = todayKey > dayKeys[0] ? todayKey : dayKeys[0];
  manualDayEl.max = dayKeys[dayKeys.length - 1];
  const defaultDay = dayKeys.find((dayKey) => dayKey >= manualDayEl.min) || dayKeys[0];
  manualDayEl.value = dayKeys.includes(manualDayEl.value) && manualDayEl.value >= manualDayEl.min ? manualDayEl.value : defaultDay;
  if (manualDayEl.value) {
    const [year, month] = manualDayEl.value.split('-').map(Number);
    manualCalendarMonth = new Date(year, month - 1, 1);
  }
  renderManualDayCalendar();
  renderManualSelectedDay();
}

function renderManualDayCalendar() {
  if (!manualDayCalendarEl) return;
  const year = manualCalendarMonth.getFullYear();
  const month = manualCalendarMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const totalDays = lastDay.getDate();
  const todayKey = new Date().toISOString().slice(0, 10);
  const minDay = manualDayEl.min || todayKey;
  const maxDay = manualDayEl.max || '9999-12-31';
  const selectedDay = manualDayEl.value;

  const dayButtons = [];
  for (let i = 0; i < startWeekday; i += 1) {
    dayButtons.push('<span class="day-cell day-cell-empty"></span>');
  }

  for (let day = 1; day <= totalDays; day += 1) {
    const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isOutOfRange = dayKey < minDay || dayKey > maxDay;
    const isUnavailable = !manualAvailableDayKeys.has(dayKey) || isOutOfRange;
    const isSelected = selectedDay === dayKey;
    dayButtons.push(`
      <button
        type="button"
        class="day-cell ${isUnavailable ? 'is-unavailable' : 'is-available'} ${isSelected ? 'is-selected' : ''}"
        data-manual-day-key="${dayKey}"
        ${isUnavailable ? 'disabled' : ''}
      >
        ${day}
      </button>
    `);
  }

  manualDayCalendarEl.innerHTML = `
    <div class="day-calendar-header">
      <button type="button" class="day-calendar-nav" data-manual-cal-nav="prev" aria-label="Mês anterior">‹</button>
      <p>${formatMonthYear(manualCalendarMonth)}</p>
      <button type="button" class="day-calendar-nav" data-manual-cal-nav="next" aria-label="Próximo mês">›</button>
    </div>
    <div class="day-calendar-weekdays">
      <span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span>
    </div>
    <div class="day-calendar-grid">${dayButtons.join('')}</div>
  `;

  manualDayCalendarEl.querySelectorAll('[data-manual-day-key]').forEach((button) => {
    button.addEventListener('click', () => {
      manualDayEl.value = button.dataset.manualDayKey;
      if (manualSelectedSlot && getSlotDayKey(manualSelectedSlot) !== manualDayEl.value) {
        manualSelectedSlot = null;
        manualSelectedSlotEl.value = '';
      }
      renderManualSelectedDay();
      renderManualDayCalendar();
    });
  });

  manualDayCalendarEl.querySelectorAll('[data-manual-cal-nav]').forEach((button) => {
    button.addEventListener('click', () => {
      const nextMonth = new Date(manualCalendarMonth);
      nextMonth.setMonth(manualCalendarMonth.getMonth() + (button.dataset.manualCalNav === 'next' ? 1 : -1));
      manualCalendarMonth = nextMonth;
      renderManualDayCalendar();
    });
  });
}

function renderManualSelectedDay() {
  const selectedDay = manualDayEl.value;
  if (!selectedDay) {
    manualSlotsEl.innerHTML = '<p>Escolhe um dia no calendário para ver horários livres.</p>';
    manualSelectedDayLabelEl.textContent = 'Nenhum dia selecionado';
    return;
  }

  const daySlots = manualAllSlots.filter((slot) => getSlotDayKey(slot) === selectedDay).sort((a, b) => new Date(a.start) - new Date(b.start));
  manualSelectedDayLabelEl.textContent = formatDay(selectedDay);

  if (!daySlots.length) {
    manualSlotsEl.innerHTML = '<p>Não existem horários livres para este dia.</p>';
    return;
  }

  manualSlotsEl.innerHTML = `<div class="slot-grid">${daySlots.map(createManualSlotBlock).join('')}</div>`;
  manualSlotsEl.querySelectorAll('[data-manual-slot-start]').forEach((button) => {
    button.addEventListener('click', () => {
      const slotStart = button.dataset.manualSlotStart;
      manualSelectedSlot = manualAllSlots.find((slot) => slot.start === slotStart) || null;
      manualSelectedSlotEl.value = manualSelectedSlot ? `${formatDay(getSlotDayKey(manualSelectedSlot))} ${formatSlotLabel(manualSelectedSlot)}` : '';
      renderManualSelectedDay();
    });
  });
}

function renderManualSlotsForService() {
  if (!dashboardData) return;

  manualSelectedServiceId = manualServiceEl.value;
  manualSelectedBarberId = manualBarberEl.value;

  const currentService = (dashboardData.config?.services || []).find((service) => service.id === manualSelectedServiceId);
  manualServiceDetailsEl.textContent = currentService ? `${formatMoney(currentService.price)} • ${currentService.durationMinutes} min` : '';

  const availability = dashboardData.availabilityByService.find((item) => item.serviceId === manualSelectedServiceId && item.barberId === manualSelectedBarberId);
  manualAllSlots = (availability?.slots || []).flatMap((day) => day.slots);

  if (manualSelectedSlot && !manualAllSlots.some((slot) => slot.start === manualSelectedSlot.start)) {
    manualSelectedSlot = null;
    manualSelectedSlotEl.value = '';
  }
  setupManualDayPicker();
}

function requestBlock(request) {
  return `
    <article class="booking-block">
      <p class="slot-time">${formatSlotLabel({ start: request.slotStart, end: request.slotEnd })}</p>
      <p class="slot-service"><strong>${request.name}</strong> · ${request.phone}</p>
      ${request.email ? `<p class="slot-service">${request.email}</p>` : ''}
      <p class="slot-service">${request.serviceName || 'N/A'}${request.servicePrice != null ? ` (${formatMoney(request.servicePrice)})` : ''}</p>
      <p class="slot-service">Barbeiro: ${request.barberName || 'N/A'}</p>
      <button type="button" data-delete-request="${request.id}" class="danger">Eliminar marcação</button>
    </article>
  `;
}

function renderRequests(requests = []) {
  if (!requestsDayFilterEl.value) {
    requestsEl.innerHTML = '<p>Escolhe um dia no calendário para ver marcações.</p>';
    return;
  }

  const visibleRequests = requests.filter((request) => getSlotDayKey({ start: request.slotStart }) === requestsDayFilterEl.value);
  if (!visibleRequests.length) {
    requestsEl.innerHTML = '<p>Sem marcações para o dia selecionado.</p>';
    return;
  }

  requestsEl.innerHTML = `<div class="slot-grid">${visibleRequests.map(requestBlock).join('')}</div>`;
  requestsEl.querySelectorAll('[data-delete-request]').forEach((button) => {
    button.addEventListener('click', () => deleteRequest(button.dataset.deleteRequest));
  });
}

function fillConfigForm(config) {
  currentBarbers = (config.barbers || []).map((barber, index) => ({
    id: barber.id || `barbeiro-${index + 1}`,
    name: barber.name || `Barbeiro ${index + 1}`,
    photo: barber.photo || '',
    photoPublicId: barber.photoPublicId || '',
    weeklySchedule: barber.weeklySchedule || createDefaultWeeklySchedule()
  }));

  if (!currentBarbers.length) currentBarbers = [createDefaultBarber(1)];
  if (!currentBarbers.some((barber) => barber.id === selectedConfigBarberId)) {
    selectedConfigBarberId = currentBarbers[0].id;
  }

  renderBarberTabs();
  renderSelectedBarberEditor();

  breaksListEl.innerHTML = '';
  const normalizedBreaks = (config.breakPeriods || []).map((period) => ({
    ...period,
    barberIds: Array.isArray(period.barberIds) && period.barberIds.length ? period.barberIds : currentBarbers.map((barber) => barber.id)
  }));
  normalizedBreaks.forEach((period) => addBreakRow(period));

  closuresListEl.innerHTML = '';
  const normalizedClosures = ((config.closedDateRules || []).length ? config.closedDateRules : (config.closedDates || []).map((date) => ({ date, fullDay: true, start: '', end: '' }))).map((closure) => ({
    ...closure,
    barberIds: Array.isArray(closure.barberIds) && closure.barberIds.length ? closure.barberIds : currentBarbers.map((barber) => barber.id)
  }));
  normalizedClosures.forEach((closure) => addClosureRow(closure));

  servicesListEl.innerHTML = '';
  (config.services || []).forEach((service) => addServiceRow(service));
  if (!servicesListEl.children.length) addServiceRow();

  updateTargetOptions();
}

async function loadDashboard({ force = false } = {}) {
  if (!force && shouldPauseAutoRefresh()) {
    authStatusEl.textContent = 'Auto-atualização pausada enquanto estás a editar.';
    return;
  }

  authStatusEl.textContent = '';
  if (!passwordEl.value.trim()) {
    authStatusEl.textContent = 'Introduz a password para entrar.';
    setAuthenticatedState(false);
    return;
  }

  try {
    const { response, data } = await fetchJsonSafely(apiUrl('/api/admin/dashboard'), {
      headers: { 'x-admin-password': passwordEl.value, 'x-business-id': businessId }
    });

    if (!response.ok) {
      authStatusEl.textContent = data.error || 'Erro ao carregar painel.';
      setAuthenticatedState(false);
      if (response.status === 401 || response.status === 403) window.localStorage.removeItem(ADMIN_PASSWORD_STORAGE_KEY);
      return;
    }

    const requestDayKeys = [...new Set((data.requests || []).map((request) => getSlotDayKey({ start: request.slotStart })))].sort();
    requestsDayFilterEl.min = requestDayKeys[0] || '';
    requestsDayFilterEl.max = requestDayKeys[requestDayKeys.length - 1] || '';
    if (!requestDayKeys.includes(requestsDayFilterEl.value)) requestsDayFilterEl.value = requestDayKeys[0] || '';

    dashboardData = data;
    window.localStorage.setItem(ADMIN_PASSWORD_STORAGE_KEY, passwordEl.value);
    setAuthenticatedState(true);
    fillConfigForm(data.config);
    renderManualBarberOptions(data.config.barbers || []);
    renderManualServiceOptions(data.config.services || []);
    renderManualSlotsForService();
    renderRequests(data.requests);
    renderKolapsoStats(data.requests || []);
    isConfigDirty = false;
    isManualFormDirty = false;
    authStatusEl.textContent = 'Sessão iniciada.';
    configStatusEl.textContent = 'Painel carregado.';

    if (!dashboardRefreshTimer) {
      dashboardRefreshTimer = setInterval(() => {
        if (passwordEl.value.trim()) loadDashboard({ force: false });
      }, 60 * 1000);
    }
  } catch (error) {
    authStatusEl.textContent = 'Sem ligação ao servidor. Tenta novamente.';
    setAuthenticatedState(false);
  }
}

function getVerificationChannel() {
  return String(window.BOOKING_NOTIFICATION_CHANNEL || 'whatsapp').toLowerCase() === 'email'
    ? 'email'
    : 'whatsapp';
}

function applyVerificationChannelRequirements() {
  const isEmailVerification = getVerificationChannel() === 'email';

  if (manualPhoneEl) manualPhoneEl.required = !isEmailVerification;
  if (manualEmailEl) manualEmailEl.required = isEmailVerification;
  if (manualPhoneLabelEl) {
    manualPhoneLabelEl.textContent = isEmailVerification ? 'Telefone (opcional)' : 'Telefone';
  }
  if (manualEmailLabelEl) {
    manualEmailLabelEl.textContent = isEmailVerification ? 'E-mail' : 'E-mail (opcional)';
  }
}

async function deleteRequest(requestId) {
  const confirmed = window.confirm('Tens a certeza que queres eliminar esta marcação?');
  if (!confirmed) return;

  try {
    const { response, data } = await fetchJsonSafely(apiUrl(`/api/admin/requests/${requestId}`), {
      method: 'DELETE',
      headers: { 'x-admin-password': passwordEl.value, 'x-business-id': businessId }
    });

    if (!response.ok) {
      configStatusEl.textContent = data.error || 'Não foi possível eliminar marcação.';
      return;
    }

    configStatusEl.textContent = data.message || 'Marcação eliminada.';
    await loadDashboard({ force: true });
  } catch (error) {
    configStatusEl.textContent = 'Falha de ligação ao eliminar marcação.';
  }
}

loadDashboardBtn.addEventListener('click', () => loadDashboard({ force: true }));
logoutAdminBtn.addEventListener('click', logoutAdmin);
addServiceBtn.addEventListener('click', () => addServiceRow());
addBreakBtn.addEventListener('click', () => addBreakRow({ barberIds: currentBarbers.map((barber) => barber.id) }));
addClosureBtn.addEventListener('click', () => addClosureRow({ barberIds: currentBarbers.map((barber) => barber.id) }));
addBarberBtn.addEventListener('click', () => {
  saveSelectedBarberDraft();
  const newBarber = createDefaultBarber(currentBarbers.length + 1);
  currentBarbers.push(newBarber);
  selectedConfigBarberId = newBarber.id;
  renderBarberTabs();
  renderSelectedBarberEditor();
  updateTargetOptions();
  configStatusEl.textContent = 'Novo barbeiro adicionado (falta guardar configuração).';
});

barberNameEl.addEventListener('input', () => {
  isConfigDirty = true;
  saveSelectedBarberDraft();
  renderBarberTabs();
  updateTargetOptions();
});

configFormEl.addEventListener('input', () => {
  isConfigDirty = true;
});

configFormEl.addEventListener('change', () => {
  isConfigDirty = true;
});

barberPhotoUploadEl.addEventListener('change', async () => {
  const file = barberPhotoUploadEl.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    if (!dataUrl.startsWith('data:image/')) {
      configStatusEl.textContent = 'Ficheiro inválido. Escolhe uma imagem.';
      return;
    }

    try {
      configStatusEl.textContent = 'A enviar imagem para o Cloudinary...';
      const { response, data } = await fetchJsonSafely(apiUrl('/api/admin/upload-image'), {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ dataUrl })
      });

      if (!response.ok || !data?.url) {
        configStatusEl.textContent = data.error || 'Falha ao enviar imagem para o Cloudinary.';
        return;
      }

      barberPhotoPreviewEl.src = data.url;
      const barber = getSelectedConfigBarber();
      if (barber) barber.photoPublicId = data.publicId || '';
      saveSelectedBarberDraft();
      renderBarberTabs();
      configStatusEl.textContent = 'Imagem enviada com sucesso para o Cloudinary.';
    } catch (error) {
      configStatusEl.textContent = 'Sem ligação ao servidor para enviar imagem.';
    } finally {
      barberPhotoUploadEl.value = '';
    }
  };
  reader.readAsDataURL(file);
});

manualBarberEl.addEventListener('change', renderManualSlotsForService);
manualServiceEl.addEventListener('change', renderManualSlotsForService);
manualFormEl.addEventListener('input', () => {
  isManualFormDirty = true;
});
manualFormEl.addEventListener('change', () => {
  isManualFormDirty = true;
});
manualDayEl.addEventListener('change', () => {
  if (manualDayEl.value && !manualAvailableDayKeys.has(manualDayEl.value)) {
    manualDayEl.value = manualAvailableDayKeys.size ? [...manualAvailableDayKeys][0] : '';
  }
  if (manualDayEl.value) {
    const [year, month] = manualDayEl.value.split('-').map(Number);
    manualCalendarMonth = new Date(year, month - 1, 1);
  }
  if (manualSelectedSlot && getSlotDayKey(manualSelectedSlot) !== manualDayEl.value) {
    manualSelectedSlot = null;
    manualSelectedSlotEl.value = '';
  }
  renderManualSelectedDay();
  renderManualDayCalendar();
});
requestsDayFilterEl.addEventListener('change', () => renderRequests(dashboardData?.requests || []));

configFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  configStatusEl.textContent = 'A guardar configuração...';

  const barbersPayload = serializeBarbersForPayload();
  const firstBarber = barbersPayload[0];
  const weeklySchedule = firstBarber?.weeklySchedule || createDefaultWeeklySchedule();
  const breakPeriods = parseBreaksInput();

  const payload = {
    services: parseServicesInput(),
    breakPeriods,
    barbers: barbersPayload,
    closedDateRules: parseClosuresInput(),
    weeklySchedule,
    openWeekdays: weeklySchedule.filter((entry) => entry.enabled).map((entry) => entry.weekday),
    closedDates: []
  };

  try {
    const { response, data } = await fetchJsonSafely(apiUrl('/api/admin/config'), {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      configStatusEl.textContent = data.error || 'Erro ao guardar configuração.';
      return;
    }

    configStatusEl.textContent = data.message || 'Configuração guardada.';
    await loadDashboard({ force: true });
  } catch (error) {
    configStatusEl.textContent = 'Falha de ligação ao guardar configuração.';
  }
});

manualFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!manualSelectedSlot || !manualSelectedServiceId || !manualSelectedBarberId) {
    manualStatusEl.textContent = 'Seleciona serviço, barbeiro, dia e bloco.';
    return;
  }

  const formData = new FormData(manualFormEl);
  const payload = {
    serviceId: manualSelectedServiceId,
    barberId: manualSelectedBarberId,
    slotStart: manualSelectedSlot.start,
    name: formData.get('manual-name'),
    phone: (manualPhoneInput && manualPhoneInput.getValue()) || formData.get('manual-phone'),
    email: formData.get('manual-email')
  };

  manualStatusEl.textContent = 'A criar marcação manual...';

  try {
    const { response, data } = await fetchJsonSafely(apiUrl('/api/admin/manual-booking'), {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      manualStatusEl.textContent = data.error || 'Erro na marcação manual.';
      return;
    }

    manualStatusEl.textContent = data.message || 'Marcação manual criada.';
    manualFormEl.reset();
    if (manualPhoneInput) manualPhoneInput.reset();
    isManualFormDirty = false;
    manualSelectedSlot = null;
    manualSelectedSlotEl.value = '';
    await loadDashboard({ force: true });
  } catch (error) {
    manualStatusEl.textContent = 'Falha de ligação ao criar marcação manual.';
  }
});

setAuthenticatedState(false);
applyVerificationChannelRequirements();
const savedPassword = window.localStorage.getItem(ADMIN_PASSWORD_STORAGE_KEY);
if (savedPassword) {
  passwordEl.value = savedPassword;
  loadDashboard({ force: true });
}

function renderKolapsoStats(requests){
  const el=document.getElementById('kolapso-stats');if(!el)return;
  const future=requests.filter(r=>r.status==='approved'&&new Date(r.slotStart)>=new Date());
  const total=future.reduce((sum,r)=>sum+(Number(r.servicePrice)||0),0);
  const clients=new Set(future.map(r=>r.phone||r.email||r.id)).size;
  const counts=new Map();future.forEach(r=>counts.set(r.serviceName||'Serviço',(counts.get(r.serviceName||'Serviço')||0)+1));
  const top=[...counts].sort((a,b)=>b[1]-a[1])[0];
  const metrics=[['Marcações futuras',String(future.length)],['Valor previsto',new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(total)],['Clientes agendados',String(clients)],['Mais reservado',top?top[0]:'—']];
  el.replaceChildren(...metrics.map(([label,value])=>{const box=document.createElement('div');box.className='kolapso-stat';const s=document.createElement('strong');s.textContent=value;const l=document.createElement('span');l.textContent=label;box.append(s,l);return box}));
}