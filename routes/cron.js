const express = require('express');
const { requireCronSecret } = require('../middleware/requireCronSecret');
const { handleReminders, handleCleanup, handleCloudinaryCleanup } = require('../services/cron');

const router = express.Router();

router.get('/cron/reminders', requireCronSecret, async (req, res) => {
  try {
    await handleReminders();
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Cron/reminders]', err?.message);
    return res.status(500).json({ error: err?.message });
  }
});

router.get('/cron/cleanup', requireCronSecret, async (req, res) => {
  try {
    await handleCleanup();
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Cron/cleanup]', err?.message);
    return res.status(500).json({ error: err?.message });
  }
});

router.get('/cron/cloudinary-cleanup', requireCronSecret, async (req, res) => {
  try {
    await handleCloudinaryCleanup();
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Cron/cloudinary-cleanup]', err?.message);
    return res.status(500).json({ error: err?.message });
  }
});

module.exports = router;
