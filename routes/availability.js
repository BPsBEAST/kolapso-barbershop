const express = require('express');
const { availabilityRateLimit } = require('../middleware/rateLimits');
const { loadStore } = require('../storage/store');
const { buildAvailableSlots, groupSlotsByDay } = require('../services/slots');

const router = express.Router();

router.get('/availability', availabilityRateLimit, async (req, res) => {
  const store = await loadStore(req.businessId);
  const serviceId = String(req.query.serviceId || '');
  const barberId = String(req.query.barberId || '');
  const slots = buildAvailableSlots(store, serviceId, barberId);
  res.json({
    config: store.config,
    days: groupSlotsByDay(slots)
  });
});

router.get('/slots', availabilityRateLimit, async (req, res) => {
  try {
    const store = await loadStore(req.businessId);
    const serviceId = String(req.query.serviceId || '');
    const barberId = String(req.query.barberId || '');
    const ordered = buildAvailableSlots(store, serviceId, barberId).sort((a, b) => new Date(a.start) - new Date(b.start));
    res.json(ordered);
  } catch (error) {
    console.error('Falha ao carregar horários:', error?.message || error);
    return res.status(503).json({ error: 'Não foi possível carregar horários.' });
  }
});

module.exports = router;
