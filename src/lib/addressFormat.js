export function phoneDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function formatPhone(value) {
  const digits = phoneDigits(value);
  if (digits.length < 10) return digits;
  const number = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  return digits.length > 10 ? `${number} ${digits.slice(10)}` : number;
}

export function phoneLink(value) {
  const digits = phoneDigits(value);
  return `tel:${digits.slice(0, 10)}${digits.length > 10 ? ';ext=' + digits.slice(10) : ''}`;
}

const usCountry = country => /^(?:us|usa|unitedstates(?:ofamerica)?)?$/i.test(String(country ?? '').replace(/[.\s]/g, ''));
const canadianCode = /^[a-z]\d[a-z]\d[a-z]\d$/i;

export function normalizePostalCode(value, country) {
  const text = String(value ?? '').trim();
  const compact = text.replace(/[\s-]/g, '');
  if (canadianCode.test(compact)) return compact.toUpperCase();
  // Keep unfamiliar international formats intact, including letters.
  if (usCountry(country) && !/\p{L}/u.test(text)) return text.replace(/\D/g, '');
  return text;
}

export function formatPostalCode(value, country) {
  const code = normalizePostalCode(value, country);
  if (canadianCode.test(code)) return code.slice(0, 3) + ' ' + code.slice(3);
  if (usCountry(country) && /^\d{9}$/.test(code)) return code.slice(0, 5) + '-' + code.slice(5);
  return code;
}

export function normalizeAddress(address) {
  return {
    ...address,
    phone: phoneDigits(address.phone),
    postalCode: normalizePostalCode(address.postalCode, address.country),
  };
}

// Status-only order updates must leave both stored addresses untouched.
export function normalizeOrderAddresses(order) {
  const fields = { ...order };
  if (order.billing) fields.billing = normalizeAddress(order.billing);
  if (order.shipping) fields.shipping = normalizeAddress(order.shipping);
  return fields;
}
