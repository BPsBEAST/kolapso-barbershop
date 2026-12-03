const crypto = require('crypto');
const {
  DEFAULT_BUSINESS_ID,
  BUSINESS_REGISTRY_ID,
  CLOUDINARY_BARBER_TRANSFORMATION
} = require('../config');
const { sanitizeBusinessId } = require('../utils/businessId');
const {
  sanitizeCloudinaryPublicId,
  extractCloudinaryPublicIdFromUrl
} = require('../storage/normalize');
const { loadStore } = require('../storage/store');
const { getBusinessIdsForCleanup } = require('../storage/businessIds');

function getCloudinaryConfig() {
  let cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUDNAME || '').trim();
  let apiKey = String(process.env.CLOUDINARY_API_KEY || process.env.CLOUDINARY_KEY || '').trim();
  let apiSecret = String(process.env.CLOUDINARY_API_SECRET || process.env.CLOUDINARY_SECRET || '').trim();

  const cloudinaryUrl = String(process.env.CLOUDINARY_URL || '').trim();
  if (cloudinaryUrl && (!cloudName || !apiKey || !apiSecret)) {
    try {
      const parsed = new URL(cloudinaryUrl);
      if (parsed.protocol === 'cloudinary:') {
        cloudName = cloudName || String(parsed.hostname || '').trim();
        apiKey = apiKey || decodeURIComponent(String(parsed.username || '').trim());
        apiSecret = apiSecret || decodeURIComponent(String(parsed.password || '').trim());
      }
    } catch (error) {
      console.warn('CLOUDINARY_URL inválido. Ignorado.');
    }
  }

  if (!cloudName || !apiKey || !apiSecret) {
    return {
      cloudName,
      apiKey,
      apiSecret,
      isConfigured: false,
      missing: [
        !cloudName ? 'cloud_name' : '',
        !apiKey ? 'api_key' : '',
        !apiSecret ? 'api_secret' : ''
      ].filter(Boolean)
    };
  }

  return { cloudName, apiKey, apiSecret, isConfigured: true, missing: [] };
}

function createCloudinarySignature(params, apiSecret) {
  const signaturePayload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  return crypto.createHash('sha1').update(`${signaturePayload}${apiSecret}`).digest('hex');
}

function sanitizeCloudinaryFolder(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '');

  return normalized || DEFAULT_BUSINESS_ID;
}

async function cloudinaryAdminRequest(resourcePath, { method = 'GET', query = null, body = null } = {}) {
  const cloudinaryConfig = getCloudinaryConfig();
  if (!cloudinaryConfig.isConfigured) {
    throw new Error(`Cloudinary não configurado (${cloudinaryConfig.missing.join(', ')}).`);
  }

  const url = new URL(`https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/${resourcePath}`);
  if (query && typeof query === 'object') {
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      url.searchParams.set(key, String(value));
    });
  }

  const headers = {
    Authorization: `Basic ${Buffer.from(`${cloudinaryConfig.apiKey}:${cloudinaryConfig.apiSecret}`).toString('base64')}`
  };

  let payload = undefined;
  if (body) {
    const params = new URLSearchParams();
    Object.entries(body).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((entry) => params.append(`${key}[]`, String(entry)));
        return;
      }
      if (value === undefined || value === null) return;
      params.set(key, String(value));
    });
    payload = params.toString();
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  const response = await fetch(url, { method, headers, body: payload });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data?.error?.message || JSON.stringify(data) || 'sem detalhe';
    throw new Error(`Cloudinary Admin API ${method} ${resourcePath} falhou (${response.status}): ${detail}`);
  }
  return data;
}

async function listCloudinaryResourcesByPrefix(prefix) {
  const resources = [];
  let nextCursor = null;

  do {
    const data = await cloudinaryAdminRequest('resources/image/upload', {
      query: {
        prefix,
        max_results: 500,
        next_cursor: nextCursor
      }
    });
    if (Array.isArray(data?.resources)) resources.push(...data.resources);
    nextCursor = data?.next_cursor || null;
  } while (nextCursor);

  return resources;
}

async function listCloudinaryResourcesForPrefixes(prefixes = []) {
  const uniquePrefixes = [...new Set((Array.isArray(prefixes) ? prefixes : []).map(sanitizeCloudinaryFolder).filter(Boolean))];
  const byPublicId = new Map();

  for (const prefix of uniquePrefixes) {
    const resources = await listCloudinaryResourcesByPrefix(prefix);
    resources.forEach((asset) => {
      const publicId = sanitizeCloudinaryPublicId(asset?.public_id);
      if (!publicId || byPublicId.has(publicId)) return;
      byPublicId.set(publicId, asset);
    });
  }

  return [...byPublicId.values()];
}

function getBusinessCloudinaryCleanupPrefixes(businessId) {
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  return [normalizedBusinessId];
}

function getStoreCloudinaryPublicIds(store) {
  const ids = new Set();
  const barbers = Array.isArray(store?.config?.barbers) ? store.config.barbers : [];
  barbers.forEach((barber) => {
    const publicId = sanitizeCloudinaryPublicId(barber?.photoPublicId || extractCloudinaryPublicIdFromUrl(barber?.photo));
    if (publicId) ids.add(publicId);
  });
  return ids;
}

async function getUsedCloudinaryPublicIdsAcrossBusinesses() {
  const used = new Set();
  const businessIds = await getBusinessIdsForCleanup();

  await Promise.all(
    businessIds.map(async (businessId) => {
      const store = await loadStore(businessId);
      getStoreCloudinaryPublicIds(store).forEach((publicId) => used.add(publicId));
    })
  );

  return used;
}

async function executeCloudinaryCleanup({ scope = 'business', businessId = DEFAULT_BUSINESS_ID, dryRun = true, prefix = '' } = {}) {
  const normalizedScope = String(scope || 'business').trim().toLowerCase() === 'global' ? 'global' : 'business';
  const normalizedBusinessId = sanitizeBusinessId(businessId);
  const globalCleanupPrefixes = normalizedScope === 'global'
    ? [...new Set((await getBusinessIdsForCleanup()).flatMap((id) => getBusinessCloudinaryCleanupPrefixes(id))), ...getBusinessCloudinaryCleanupPrefixes(BUSINESS_REGISTRY_ID)]
    : [];
  const cleanupPrefixes = prefix
    ? [sanitizeCloudinaryFolder(prefix)]
    : normalizedScope === 'global'
      ? globalCleanupPrefixes
      : getBusinessCloudinaryCleanupPrefixes(normalizedBusinessId);
  const resources = await listCloudinaryResourcesForPrefixes(cleanupPrefixes);
  const cloudinaryIds = new Set(resources.map((asset) => sanitizeCloudinaryPublicId(asset?.public_id)).filter(Boolean));
  const usedIds = normalizedScope === 'global'
    ? await getUsedCloudinaryPublicIdsAcrossBusinesses()
    : getStoreCloudinaryPublicIds(await loadStore(normalizedBusinessId));
  const orphanIds = [...cloudinaryIds].filter((publicId) => !usedIds.has(publicId));

  const removalEnabled = false;
  const effectiveDryRun = dryRun || !removalEnabled;

  return {
    scope: normalizedScope,
    dryRun: Boolean(effectiveDryRun),
    businessId: normalizedScope === 'business' ? normalizedBusinessId : null,
    prefixes: cleanupPrefixes,
    scannedAssets: cloudinaryIds.size,
    usedAssets: usedIds.size,
    orphanCount: orphanIds.length,
    orphanIds,
    deletedCount: 0
  };
}

module.exports = {
  getCloudinaryConfig,
  createCloudinarySignature,
  sanitizeCloudinaryFolder,
  executeCloudinaryCleanup,
  CLOUDINARY_BARBER_TRANSFORMATION
};
