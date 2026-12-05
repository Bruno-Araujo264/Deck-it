import { z } from 'zod';

export class AuthInputError extends Error {}

export function passwordResetUrl(): URL {
  try {
    const url = new URL(process.env.PASSWORD_RESET_URL || '');
    if (url.protocol === 'http:' || url.protocol === 'https:') return url;
  } catch {
    // A URL completa é necessária para montar o link enviado por email.
  }
  throw new Error('Configure PASSWORD_RESET_URL com uma URL completa iniciada em http:// ou https://.');
}

export function normalizeEmail(value: unknown): string {
  const parsed = z.string().trim().toLowerCase().max(255).pipe(z.email()).safeParse(value);
  if (!parsed.success) throw new AuthInputError('E-mail inválido.');
  return parsed.data;
}

export function validatePassword(value: unknown): asserts value is string {
  // Política do projeto: mínimo de 6 caracteres; bcrypt limita a entrada a 72 bytes.
  if (typeof value !== 'string' || Array.from(value).length < 6 || Buffer.byteLength(value, 'utf8') > 72) {
    throw new AuthInputError('A senha deve ter pelo menos 6 caracteres e no máximo 72 bytes.');
  }
}
