const { registerBusinessId } = require('../lib/businessRegistry');
const { getBusinessIdFromRequest } = require('../utils/businessId');

function attachBusinessId(req, res, next) {
  req.businessId = getBusinessIdFromRequest(req);
  if (req.businessId) registerBusinessId(req.businessId).catch(() => {});
  next();
}

module.exports = { attachBusinessId };
