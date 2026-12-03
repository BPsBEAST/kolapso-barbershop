const express = require('express');
const path = require('path');
const { PUBLIC_DIR } = require('../config');

const router = express.Router();

router.get('/admin', (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

module.exports = router;
