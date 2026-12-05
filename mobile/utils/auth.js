export function isValidEmail(value) {
  return typeof value === 'string' && value.trim().length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function getPasswordError(value) {
  if (typeof value !== 'string' || Array.from(value).length < 6) return 'passwordTooShort';
  const bytes = Array.from(value).reduce((sum, character) => {
    const point = character.codePointAt(0);
    return sum + (point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4);
  }, 0);
  return bytes > 72 ? 'passwordTooLong' : '';
}

export function isValidPassword(value) {
  return getPasswordError(value) === '';
}

export function isValidCode(value) {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}
