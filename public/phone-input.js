(function () {
  const DEFAULT_COUNTRY = 'pt';

  function getFallbackInternationalNumber(input, instance, initialCountry) {
    const rawValue = String((input && input.value) || '').trim();
    if (!rawValue) return '';
    if (rawValue.startsWith('+')) return rawValue;

    const digitsOnly = rawValue.replace(/\D/g, '');
    const countryData = instance && typeof instance.getSelectedCountryData === 'function'
      ? instance.getSelectedCountryData()
      : null;
    const dialCode = String((countryData && countryData.dialCode) || (initialCountry === 'pt' ? '351' : '')).trim();

    return dialCode && digitsOnly ? `+${dialCode}${digitsOnly}` : rawValue;
  }

  window.createInternationalPhoneInput = function createInternationalPhoneInput(input, options = {}) {
    if (!input) {
      return {
        getValue: () => '',
        reset: () => {}
      };
    }

    const initialCountry = options.initialCountry || DEFAULT_COUNTRY;
    const instance = typeof window.intlTelInput === 'function'
      ? window.intlTelInput(input, {
        initialCountry,
        countryOrder: ['pt', 'br', 'es', 'fr', 'gb', 'us'],
        countrySearch: true,
        countrySelectorMode: 'DROPDOWN',
        separateDialCode: true,
        showFlags: true,
        strictMode: true,
        ...options
      })
      : null;

    return {
      instance,
      getValue: () => {
        const rawValue = String(input.value || '').trim();
        if (!rawValue) return '';

        const formattedValue = instance && typeof instance.getNumber === 'function'
          ? instance.getNumber()
          : '';
        return formattedValue || getFallbackInternationalNumber(input, instance, initialCountry);
      },
      reset: () => {
        input.value = '';
        if (instance && typeof instance.setCountry === 'function') {
          instance.setCountry(initialCountry);
        }
      }
    };
  };
})();
