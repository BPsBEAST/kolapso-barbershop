function normalizePortugueseMobileNumber(digitsOnly) {
  if (/^9\d{8}$/.test(digitsOnly)) {
    return `351${digitsOnly}`;
  }

  return digitsOnly;
}

function sanitizePhoneForVerification(phone) {
  const rawValue = String(phone || '').trim();
  if (!rawValue) return '';

  const hasPlusPrefix = rawValue.startsWith('+');
  const digitsOnly = rawValue.replace(/\D/g, '');
  if (!digitsOnly) return '';

  const normalizedDigits = normalizePortugueseMobileNumber(digitsOnly);

  return hasPlusPrefix ? `+${normalizedDigits}` : normalizedDigits;
}

function generateBookingVerificationCode() {
  const randomCode = Math.floor(Math.random() * 1000000);
  return String(randomCode).padStart(6, '0');
}

module.exports = { sanitizePhoneForVerification, generateBookingVerificationCode, normalizePortugueseMobileNumber };
