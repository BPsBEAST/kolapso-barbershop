const express = require('express');
const { DEFAULT_BUSINESS_ID, getBookingNotificationChannel } = require('../config');

const router = express.Router();

router.get('/client-config.js', (req, res) => {
  res.type('application/javascript');
  res.send(
    `const DEFAULT_BUSINESS_ID = ${JSON.stringify(DEFAULT_BUSINESS_ID)};\n` +
    `window.TURNSTILE_SITE_KEY = ${JSON.stringify(String(process.env.TURNSTILE_SITE_KEY || '').trim())};\n` +
    `window.BOOKING_NOTIFICATION_CHANNEL = ${JSON.stringify(getBookingNotificationChannel())};`
  );
});

module.exports = router;
