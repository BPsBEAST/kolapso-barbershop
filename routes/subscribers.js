const express = require('express');
const { loadStore, saveStore } = require('../storage/store');
const { upsertSubscriber } = require('../storage/subscribers');
const { sendWhatsAppSafely } = require('../services/whatsapp');

const router = express.Router();

router.post('/subscribe', async (req, res) => {
  const { name, phone, email } = req.body;

  if (!name || !phone) {
    return res.status(400).json({ error: 'Nome e telefone são obrigatórios.' });
  }

  const normalizedEmail = String(email).trim();
  const normalizedPhone = String(phone).trim();
  const store = await loadStore(req.businessId);

  const beforeSubscribers = JSON.stringify(store.subscribers);
  upsertSubscriber(store, { name: String(name).trim(), phone: normalizedPhone, email: normalizedEmail });
  if (JSON.stringify(store.subscribers) !== beforeSubscribers) {
    await saveStore(store, req.businessId);
  }

  await sendWhatsAppSafely(
    normalizedPhone,
    `Olá ${name}, o teu contacto foi registado. Vais receber atualizações de marcações desta semana.`
  );

  return res.status(201).json({ message: 'Subscrição registada com sucesso.' });
});

module.exports = router;
