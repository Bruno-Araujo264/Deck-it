import { validatePassword, passwordResetUrl } from '../../src/services/authValidation.js';

describe('Validação de senha', () => {
  it('aceita senha com exatamente seis caracteres', () => {
    expect(() => validatePassword('123456')).not.toThrow();
  });

  it('recusa senha com menos de seis caracteres', () => {
    expect(() => validatePassword('12345')).toThrow('pelo menos 6 caracteres');
  });

  it('mantém o limite máximo de 72 bytes do bcrypt', () => {
    expect(() => validatePassword('a'.repeat(72))).not.toThrow();
    expect(() => validatePassword('a'.repeat(73))).toThrow();
    expect(() => validatePassword('á'.repeat(37))).toThrow();
  });
});

describe('URL de recuperação', () => {
  const previousUrl = process.env.PASSWORD_RESET_URL;
  const previousEnvironment = process.env.NODE_ENV;
  afterEach(() => {
    if (previousUrl === undefined) delete process.env.PASSWORD_RESET_URL;
    else process.env.PASSWORD_RESET_URL = previousUrl;
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  });

  it.each(['localhost', '127.0.0.1', '192.168.0.10', '10.0.2.2', '172.16.0.2'])('permite HTTP local para %s em desenvolvimento', (host) => {
    process.env.NODE_ENV = 'development';
    process.env.PASSWORD_RESET_URL = `http://${host}:8081/redefinir-senha`;
    expect(passwordResetUrl().protocol).toBe('http:');
  });

  it('também aceita HTTP quando NODE_ENV é production', () => {
    process.env.NODE_ENV = 'production';
    process.env.PASSWORD_RESET_URL = 'http://192.168.0.10:8081/redefinir-senha';
    expect(passwordResetUrl().protocol).toBe('http:');
    process.env.PASSWORD_RESET_URL = 'https://app.example.com/redefinir-senha';
    expect(passwordResetUrl().protocol).toBe('https:');
  });

  it.each(['http://example.com/redefinir-senha', 'http://localhost/redefinir-senha?origem=email'])('aceita URL HTTP sem depender da rede: %s', (url) => {
    process.env.PASSWORD_RESET_URL = url;
    expect(passwordResetUrl().toString()).toBe(url);
  });

  it.each(['', '/redefinir-senha', 'ftp://localhost/redefinir-senha'])('recusa valor que não forma link HTTP/HTTPS: %s', (url) => {
    process.env.NODE_ENV = 'development';
    process.env.PASSWORD_RESET_URL = url;
    expect(() => passwordResetUrl()).toThrow();
  });
});
