const { DEFAULT_BUSINESS_ID, BUSINESS_REGISTRY_ID, SUPABASE_TABLE, STORAGE_MODE } = require('../config');
const { sanitizeBusinessId } = require('../utils/businessId');
const { defaultStore } = require('./defaultStore');
const { normalizeConfig } = require('./normalize');
const { normalizeBookingRequests, pruneExpiredBookings } = require('./bookings');
const { normalizeSubscribers, enrichSubscribersEmailFromBookings } = require('./subscribers');
const { getSupabaseClient, shouldUseLocalStorage } = require('./supabase');
const { loadLocalStore, saveLocalStore, hasStoreDataToMigrate } = require('./localStore');

const STORE_COLUMNS = ['slots', 'config', 'metadata', 'subscribers', 'bookingRequests', 'registry'];
const SUPABASE_SELECT_COLUMNS = `${STORE_COLUMNS.map(toDatabaseColumnName).join(', ')}, updated_at`;

function toDatabaseColumnName(columnName) {
  return columnName.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function toStoreColumns(store) {
  const base = defaultStore();
  return {
    slots: Array.isArray(store?.slots) ? store.slots : [],
    config: store?.config || base.config,
    metadata: store?.metadata || base.metadata,
    subscribers: Array.isArray(store?.subscribers) ? store.subscribers : [],
    booking_requests: Array.isArray(store?.bookingRequests) ? store.bookingRequests : [],
    registry: store?.registry || null
  };
}

function fromStoreColumns(row) {
  return {
    slots: Array.isArray(row?.slots) ? row.slots : [],
    config: row?.config,
    metadata: row?.metadata,
    subscribers: Array.isArray(row?.subscribers) ? row.subscribers : [],
    bookingRequests: Array.isArray(row?.booking_requests) ? row.booking_requests : [],
    registry: row?.registry || undefined
  };
}

async function loadStore(businessId = DEFAULT_BUSINESS_ID) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  if (shouldUseLocalStorage()) {
    return loadLocalStore(normalizedBusinessId);
  }

  const client = getSupabaseClient();
  if (!client) {
    if (STORAGE_MODE === 'supabase') {
      throw new Error('Supabase não disponível com STORAGE_MODE=supabase.');
    }
    return loadLocalStore(normalizedBusinessId);
  }

  const { data, error } = await client
    .from(SUPABASE_TABLE)
    .select(SUPABASE_SELECT_COLUMNS)
    .eq('business_id', normalizedBusinessId)
    .maybeSingle();

  if (error) {
    console.error(`Erro ao carregar dados do Supabase para business_id=${normalizedBusinessId}:`, error.message);
    throw new Error('Falha ao ler dados no Supabase.');
  }

  if (!data) {
    const migratedLocalStore = loadLocalStore(normalizedBusinessId);
    if (hasStoreDataToMigrate(migratedLocalStore)) {
      await saveStore(migratedLocalStore, normalizedBusinessId);
      console.log(`Dados locais migrados para Supabase (business_id=${normalizedBusinessId}).`);
      return migratedLocalStore;
    }

    const createdStore = defaultStore();
    await saveStore(createdStore, normalizedBusinessId);
    console.log(`Registo criado automaticamente no Supabase (business_id=${normalizedBusinessId}).`);
    return createdStore;
  }

  const base = defaultStore();
  const sourceStore = fromStoreColumns(data);
  sourceStore._savedAt = data.updated_at;
  const normalizedConfig = normalizeConfig({
    ...base.config,
    ...(sourceStore?.config || {})
  });

  const normalizedBookingRequests = normalizeBookingRequests(sourceStore?.bookingRequests, normalizedConfig);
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
  const hadSubscribersNormalized = JSON.stringify(sourceSubscribers) !== JSON.stringify(subscribersWithRecoveredEmails);
  if (hadExpiredBookings || hadSubscribersNormalized) {
    await saveStore(normalizedStore, normalizedBusinessId);
  }

  return normalizedStore;
}

async function saveStore(store, businessId = DEFAULT_BUSINESS_ID) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  if (shouldUseLocalStorage()) {
    saveLocalStore(store, normalizedBusinessId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) {
    if (STORAGE_MODE === 'supabase') {
      throw new Error('Supabase não disponível com STORAGE_MODE=supabase.');
    }
    saveLocalStore(store, normalizedBusinessId);
    return;
  }

  const previousUpdatedAt = store._savedAt;
  const nowIso = new Date().toISOString();
  const storeColumns = toStoreColumns(store);

  if (previousUpdatedAt) {
    const { error, count } = await client
      .from(SUPABASE_TABLE)
      .update({ ...storeColumns, updated_at: nowIso })
      .eq('business_id', normalizedBusinessId)
      .eq('updated_at', previousUpdatedAt)
      .select('business_id', { count: 'exact', head: true });

    if (error) {
      console.error(`Erro ao guardar dados no Supabase para business_id=${normalizedBusinessId}:`, error.message);
      throw new Error('Falha ao guardar dados no Supabase.');
    }

    if (count === 0) {
      console.warn(`[Optimistic Lock] Conflito em business_id=${normalizedBusinessId}. Operação abortada.`);
      store._conflict = true;
      return;
    }

    store._savedAt = nowIso;
    return;
  }

  const { error } = await client.from(SUPABASE_TABLE).upsert(
    {
      business_id: normalizedBusinessId,
      ...storeColumns,
      updated_at: nowIso
    },
    { onConflict: 'business_id' }
  );

  if (error) {
    console.error(`Erro ao guardar dados no Supabase para business_id=${normalizedBusinessId}:`, error.message);
    throw new Error('Falha ao guardar dados no Supabase.');
  }

  store._savedAt = nowIso;
}

async function getBusinessRegistry() {
  const registryStore = await loadStore(BUSINESS_REGISTRY_ID);
  const parsedLastId = Number(registryStore?.registry?.lastId);
  const safeLastId = Number.isInteger(parsedLastId) && parsedLastId >= 0 ? parsedLastId : 0;
  const businesses = Array.isArray(registryStore?.registry?.businesses) ? registryStore.registry.businesses : [];

  return {
    lastId: safeLastId,
    businesses
  };
}

module.exports = { loadStore, saveStore, getBusinessRegistry };
