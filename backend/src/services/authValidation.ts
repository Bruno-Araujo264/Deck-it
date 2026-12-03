import { z } from 'zod';

export class AuthInputError extends Error {}

export function passwordResetUrl(): URL {
  const url = new URL(process.env.PASSWORD_RESET_URL || '');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('PASSWORD_RESET_URL deve ser uma URL HTTPS sem credenciais, query ou fragmento.');
  }
  return url;
}

export function normalizeEmail(value: unknown): string {
  const parsed = z.string().trim().toLowerCase().max(255).pipe(z.email()).safeParse(value);
  if (!parsed.success) throw new AuthInputError('E-mail inválido.');
  return parsed.data;
}

export function validatePassword(value: unknown): asserts value is string {
  // Aplicação sem MFA: mínimo de 15 caracteres; bcrypt limita a entrada a 72 bytes.
  if (typeof value !== 'string' || Array.from(value).length < 15 || Buffer.byteLength(value, 'utf8') > 72) {
    throw new AuthInputError('A senha deve ter pelo menos 15 caracteres e no máximo 72 bytes.');
  }
}
