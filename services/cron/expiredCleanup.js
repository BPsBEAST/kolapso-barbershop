const { loadStore, saveStore } = require('../../storage/store');
const { pruneExpiredBookings } = require('../../storage/bookings');
const { getBusinessIdsForCleanup } = require('../../storage/businessIds');

async function runExpiredBookingsCleanup() {
  try {
    const businessIds = await getBusinessIdsForCleanup();

    await Promise.all(
      businessIds.map(async (businessId) => {
        const store = await loadStore(businessId);
        if (pruneExpiredBookings(store)) {
          await saveStore(store, businessId);
        }
      })
    );
  } catch (error) {
    console.error('Falha ao limpar marcações expiradas automaticamente:', error?.message || error);
  }
}

module.exports = { runExpiredBookingsCleanup };
