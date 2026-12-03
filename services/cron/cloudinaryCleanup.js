const {
  CLOUDINARY_CLEANUP_ENABLED,
  CLOUDINARY_CLEANUP_SCOPE,
  CLOUDINARY_CLEANUP_DRY_RUN
} = require('../../config');
const { getCloudinaryConfig, executeCloudinaryCleanup } = require('../cloudinary');
const { getBusinessIdsForCleanup } = require('../../storage/businessIds');

async function runAutomaticCloudinaryCleanup() {
  if (!CLOUDINARY_CLEANUP_ENABLED) return;
  if (!getCloudinaryConfig().isConfigured) return;

  try {
    if (CLOUDINARY_CLEANUP_SCOPE === 'global') {
      const report = await executeCloudinaryCleanup({
        scope: 'global',
        dryRun: CLOUDINARY_CLEANUP_DRY_RUN
      });
      console.log(
        `[Cloudinary cleanup] scope=global dryRun=${report.dryRun} scanned=${report.scannedAssets} orphan=${report.orphanCount} deleted=${report.deletedCount}`
      );
      return;
    }

    const businessIds = await getBusinessIdsForCleanup();
    for (const businessId of businessIds) {
      const report = await executeCloudinaryCleanup({
        scope: 'business',
        businessId,
        dryRun: CLOUDINARY_CLEANUP_DRY_RUN
      });
      console.log(
        `[Cloudinary cleanup] business=${businessId} dryRun=${report.dryRun} scanned=${report.scannedAssets} orphan=${report.orphanCount} deleted=${report.deletedCount}`
      );
    }
  } catch (error) {
    console.error('Falha na limpeza automática de imagens Cloudinary:', error?.message || error);
  }
}

module.exports = { runAutomaticCloudinaryCleanup };
