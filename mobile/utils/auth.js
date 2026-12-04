export function isValidEmail(value) {
  return typeof value === 'string' && value.trim().length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function getPasswordError(value) {
  if (typeof value !== 'string' || Array.from(value).length < 15) return 'passwordTooShort';
  const bytes = Array.from(value).reduce((sum, character) => {
    const point = character.codePointAt(0);
    return sum + (point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4);
  }, 0);
  return bytes > 72 ? 'passwordTooLong' : '';
}

export function isValidPassword(value) {
  return getPasswordError(value) === '';
}

export function extractResetToken(value) {
  if (typeof value !== 'string') return '';
  const input = value.trim();
  if (/^[a-f0-9]{64}$/.test(input)) return input;
  try {
    const url = new URL(input);
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    return /^[a-f0-9]{64}$/.test(token || '') ? token : '';
  } catch {
    return '';
  }
}
