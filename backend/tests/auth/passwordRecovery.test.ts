import { jest } from '@jest/globals';
import { createHash } from 'node:crypto';

const user: any = { findUnique: jest.fn(), update: jest.fn() };
const reset: any = { deleteMany: jest.fn(), create: jest.fn(), findUnique: jest.fn() };
const tx = { user, passwordResetToken: reset };
jest.unstable_mockModule('../../src/db/client.js', () => ({ default: {
  ...tx, $transaction: jest.fn(async (callback: any) => callback(tx)),
} }));
const sendPasswordReset = jest.fn<(...args: any[]) => Promise<void>>();
const sendPasswordChanged = jest.fn<(...args: any[]) => Promise<void>>();
jest.unstable_mockModule('../../src/services/emailService.js', () => ({
  EmailService: class { sendPasswordReset = sendPasswordReset; sendPasswordChanged = sendPasswordChanged; }
}));
const { AuthService } = await import('../../src/services/authService.js');

describe('Recuperação segura de senha', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PASSWORD_RESET_URL = 'https://deckit.example/reset-password';
    user.findUnique.mockResolvedValue({ id: 1, email: 'user@example.com', passwordHash: 'hash' });
    reset.deleteMany.mockResolvedValue({ count: 1 });
    sendPasswordReset.mockResolvedValue(undefined);
    sendPasswordChanged.mockResolvedValue(undefined);
  });

  it('envia token aleatório e persiste somente hash com validade de 15 minutos', async () => {
    const start = Date.now();
    await new AuthService().forgotPassword(' USER@example.com ');
    const [email, token] = sendPasswordReset.mock.calls[0]!;
    expect(email).toBe('user@example.com');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const data = reset.create.mock.calls[0][0].data;
    expect(data).toEqual({ userId: 1, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: expect.any(Date) });
    expect(data.expiresAt.getTime() - start).toBeGreaterThanOrEqual(899000);
    expect(data.expiresAt.getTime() - start).toBeLessThanOrEqual(901000);
  });

  it('não envia email nem cria token para conta inexistente', async () => {
    user.findUnique.mockResolvedValue(null);
    await expect(new AuthService().forgotPassword('missing@example.com')).rejects.toThrow('Usuário não encontrado.');
    expect(sendPasswordReset).not.toHaveBeenCalled();
    expect(reset.create).not.toHaveBeenCalled();
  });

  it('exclui o token se o provedor de email falhar', async () => {
    sendPasswordReset.mockRejectedValueOnce(new Error('sensitive provider response'));
    await expect(new AuthService().forgotPassword('user@example.com')).rejects.toThrow('Não foi possível enviar o email de recuperação.');
    expect(reset.deleteMany).toHaveBeenLastCalledWith({ where: { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) } });
  });

  it('recusa endereço incompleto antes de gerar o token', async () => {
    process.env.PASSWORD_RESET_URL = '/redefinir-senha';
    await expect(new AuthService().forgotPassword('user@example.com')).rejects.toThrow();
    expect(reset.create).not.toHaveBeenCalled();
  });

  it('envia recuperação com URL HTTP do projeto acadêmico', async () => {
    process.env.PASSWORD_RESET_URL = 'http://192.168.0.10:8081/redefinir-senha';
    await new AuthService().forgotPassword('user@example.com');
    expect(sendPasswordReset).toHaveBeenCalledWith('user@example.com', expect.any(String));
  });

  it.each([null, { userId: 1, expiresAt: new Date(0) }])('recusa token inválido ou expirado', async (record) => {
    reset.findUnique.mockResolvedValue(record);
    await expect(new AuthService().resetPassword('a'.repeat(64), 'UmaSenhaLonga123!', 'UmaSenhaLonga123!')).rejects.toThrow('Token inválido ou expirado.');
    expect(user.update).not.toHaveBeenCalled();
  });

  it('consome token atomicamente e grava hash da nova senha', async () => {
    reset.findUnique.mockResolvedValue({ userId: 1, expiresAt: new Date(Date.now() + 60000), user: { email: 'user@example.com' } });
    await new AuthService().resetPassword('a'.repeat(64), 'UmaSenhaLonga123!', 'UmaSenhaLonga123!');
    expect(reset.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: expect.any(String), expiresAt: { gt: expect.any(Date) } } });
    expect(user.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { passwordHash: expect.stringMatching(/^\$2[ab]\$/) } });
    expect(sendPasswordChanged).toHaveBeenCalledWith('user@example.com');
  });

  it('recusa reutilização concorrente', async () => {
    reset.findUnique.mockResolvedValue({ userId: 1, expiresAt: new Date(Date.now() + 60000) });
    reset.deleteMany.mockResolvedValue({ count: 0 });
    await expect(new AuthService().resetPassword('a'.repeat(64), 'UmaSenhaLonga123!', 'UmaSenhaLonga123!')).rejects.toThrow('Token inválido ou expirado.');
    expect(user.update).not.toHaveBeenCalled();
  });

  it.each([['curta', 'curta'], ['UmaSenhaLonga123!', 'diferente'], ['á'.repeat(37), 'á'.repeat(37)]])('valida senha antes de acessar banco', async (password, confirmation) => {
    await expect(new AuthService().resetPassword('a'.repeat(64), password, confirmation)).rejects.toThrow();
    expect(reset.findUnique).not.toHaveBeenCalled();
  });
});
