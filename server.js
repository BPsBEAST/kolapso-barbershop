const { loadEnvFromDotFile } = require('./config/env');

loadEnvFromDotFile();

const {
  PORT,
  DEFAULT_BUSINESS_ID,
  STORAGE_MODE,
  SUPABASE_TABLE,
  CLOUDINARY_CLEANUP_ENABLED,
  CLOUDINARY_CLEANUP_SCOPE,
  CLOUDINARY_CLEANUP_DRY_RUN
} = require('./config');
const { createApp } = require('./app');
const { validateSupabaseSetupOrExit, getSupabaseClient, shouldUseLocalStorage } = require('./storage/supabase');
const { startLocalSchedulers } = require('./jobs/localSchedulers');
const { redis } = require('./lib/redis');

const isVercel = Boolean(process.env.VERCEL);

const app = createApp();

validateSupabaseSetupOrExit();

if (!isVercel) {
  startLocalSchedulers();

  app.listen(PORT, () => {
    console.log(`Servidor ativo em http://localhost:${PORT}`);
    console.log(`Business ID por omissão: ${DEFAULT_BUSINESS_ID}`);
    console.log(`Modo de armazenamento: ${STORAGE_MODE}`);
    console.log(`Redis: ${redis.isConfigured() ? 'Upstash configurado ✓' : 'NÃO configurado — a usar Map em memória (dev only)'}`);
    console.log(
      `Cloudinary cleanup: ${CLOUDINARY_CLEANUP_ENABLED ? 'ativo' : 'desativado'} (scope=${CLOUDINARY_CLEANUP_SCOPE}, dryRun=${CLOUDINARY_CLEANUP_DRY_RUN})`
    );
    console.log('Cron Jobs: definidos em vercel.json — /api/cron/reminders, /api/cron/cleanup, /api/cron/cloudinary-cleanup');
    if (!shouldUseLocalStorage() && getSupabaseClient()) {
      console.log(`Supabase ativo (tabela: ${SUPABASE_TABLE}).`);
    } else if (STORAGE_MODE === 'supabase') {
      console.log('Supabase obrigatório ativo.');
    } else {
      console.log('Armazenamento local JSON ativo.');
    }
  });
}

module.exports = app;
