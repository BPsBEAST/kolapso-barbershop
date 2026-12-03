const express = require('express');
const { BUSINESS_REGISTRY_ID } = require('../config');
const {
  sanitizeBusinessName,
  sanitizeBusinessType,
  sanitizeBusinessSlug,
  getBusinessIdLabel
} = require('../utils/businessId');
const { defaultStore } = require('../storage/defaultStore');
const { loadStore, saveStore, getBusinessRegistry } = require('../storage/store');

const router = express.Router();

router.post('/businesses', async (req, res) => {
  const businessName = sanitizeBusinessName(req.body?.businessName);
  const businessType = sanitizeBusinessType(req.body?.businessType);
  const businessIdLabel = sanitizeBusinessSlug(req.body?.businessIdLabel || req.body?.idLabel || businessName);

  const registry = await getBusinessRegistry();
  const existingBusiness = registry.businesses.find((entry) => getBusinessIdLabel(entry) === businessIdLabel);

  if (existingBusiness?.businessId) {
    return res.status(200).json({
      businessId: existingBusiness.businessId,
      businessIdLabel: getBusinessIdLabel(existingBusiness),
      businessName: existingBusiness.businessName,
      businessType: existingBusiness.businessType,
      message: 'Negócio já existente. A reutilizar business_id.'
    });
  }

  const nextSequence = registry.lastId + 1;
  const nextBusinessId = `${nextSequence}-${businessIdLabel}`;

  registry.lastId = nextSequence;
  registry.businesses.push({
    businessId: nextBusinessId,
    businessIdLabel,
    businessName,
    businessType,
    createdAt: new Date().toISOString()
  });

  const registryStore = defaultStore();
  registryStore.metadata = {
    businessName: 'Registo de negócios',
    businessType: 'system'
  };
  registryStore.registry = registry;
  await saveStore(registryStore, BUSINESS_REGISTRY_ID);

  const newBusinessStore = defaultStore();
  newBusinessStore.metadata = { businessName, businessType };
  await saveStore(newBusinessStore, nextBusinessId);

  return res.status(201).json({
    businessId: nextBusinessId,
    businessIdLabel,
    businessName,
    businessType,
    message: 'Negócio criado com sucesso.'
  });
});

module.exports = router;
