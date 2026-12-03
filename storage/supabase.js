const { STORAGE_MODE } = require('../config');

let supabaseClient = null;
let createSupabaseClient = null;
let supabaseFactoryLoadAttempted = false;

function getSupabaseFactory() {
  if (createSupabaseClient) return createSupabaseClient;
  if (supabaseFactoryLoadAttempted) return null;
  supabaseFactoryLoadAttempted = true;
  try {
    ({ createClient: createSupabaseClient } = require('@supabase/supabase-js'));
  } catch (error) {
    console.warn('Pacote @supabase/supabase-js não encontrado. A usar armazenamento local.');
    return null;
  }

  return createSupabaseClient;
}

function getSupabaseCredentials() {
  return {
    url: process.env.SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY
  };
}

function isSupabaseConfigured() {
  const { url, serviceRoleKey } = getSupabaseCredentials();
  return Boolean(url && serviceRoleKey);
}

function shouldUseLocalStorage() {
  if (STORAGE_MODE === 'local') return true;
  if (STORAGE_MODE === 'supabase') return false;
  return !isSupabaseConfigured();
}

function failSupabaseSetup(message) {
  console.error(message);
  // Na Vercel, process.exit/throw no arranque derruba a função serverless (500 em tudo)
  if (process.env.VERCEL) {
    return;
  }
  process.exit(1);
}

function validateSupabaseSetupOrExit() {
  if (STORAGE_MODE === 'local') {
    return;
  }

  if (!isSupabaseConfigured()) {
    if (STORAGE_MODE === 'supabase') {
      failSupabaseSetup(
        'STORAGE_MODE=supabase exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_KEY) definidos no ambiente.'
      );
    }
    return;
  }

  const factory = getSupabaseFactory();
  if (!factory) {
    failSupabaseSetup(
      'Supabase está configurado mas falta a dependência @supabase/supabase-js. Executa: npm install @supabase/supabase-js'
    );
  }
}

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (!isSupabaseConfigured()) {
    return null;
  }

  const { url: supabaseUrl, serviceRoleKey: supabaseServiceRole } = getSupabaseCredentials();

  const factory = getSupabaseFactory();
  if (!factory) {
    return null;
  }

  supabaseClient = factory(supabaseUrl, supabaseServiceRole, {
    auth: { persistSession: false }
  });

  return supabaseClient;
}

module.exports = {
  getSupabaseClient,
  getSupabaseFactory,
  isSupabaseConfigured,
  shouldUseLocalStorage,
  validateSupabaseSetupOrExit
};
