import { jest } from '@jest/globals';
import { createHmac } from 'node:crypto';
const user = { findUnique: jest.fn(), update: jest.fn() };
const reset = { upsert: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn(), findUnique: jest.fn() };
const tx = { user, passwordResetToken: reset };
jest.unstable_mockModule('../../src/db/client.js', () => ({ default: {
        ...tx, $transaction: async (callback) => callback(tx),
    } }));
const sendPasswordResetCode = jest.fn();
const sendPasswordChanged = jest.fn();
jest.unstable_mockModule('../../src/services/emailService.js', () => ({
    EmailService: class {
        sendPasswordResetCode = sendPasswordResetCode;
        sendPasswordChanged = sendPasswordChanged;
    }
}));
const { AuthService } = await import('../../src/services/authService.js');
const id = 'a'.repeat(64);
const code = '012345';
const email = 'user@example.com';
const password = 'senha6';
const digest = () => createHmac('sha256', process.env.JWT_SECRET).update(`password-reset:${id}:${email}:${code}`).digest('hex');
describe('Recuperação de senha por código', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        process.env.JWT_SECRET = 'unit-test-secret';
        delete process.env.PASSWORD_RESET_URL;
        user.findUnique.mockResolvedValue({ id: 1, email, passwordHash: 'old-hash' });
        reset.updateMany.mockResolvedValue({ count: 1 });
        reset.deleteMany.mockResolvedValue({ count: 1 });
        reset.findUnique.mockImplementation(async () => ({ userId: 1, tokenHash: digest(), verificationId: id, user: { email } }));
        sendPasswordResetCode.mockResolvedValue(undefined);
        sendPasswordChanged.mockResolvedValue(undefined);
    });
    it('envia código de seis dígitos sem depender de URL e persiste somente HMAC', async () => {
        const start = Date.now();
        const response = await new AuthService().forgotPassword(' USER@example.com ');
        expect(response).toEqual({ verificationId: expect.stringMatching(/^[a-f0-9]{64}$/) });
        const [recipient, sentCode] = sendPasswordResetCode.mock.calls[0];
        expect(recipient).toBe(email);
        expect(sentCode).toMatch(/^\d{6}$/);
        const data = reset.upsert.mock.calls[0][0].create;
        expect(data.tokenHash).toBe(createHmac('sha256', process.env.JWT_SECRET).update(`password-reset:${response.verificationId}:${email}:${sentCode}`).digest('hex'));
        expect(data.attempts).toBe(0);
        expect(data.expiresAt.getTime() - start).toBeGreaterThanOrEqual(599000);
        expect(data.expiresAt.getTime() - start).toBeLessThanOrEqual(601000);
        expect(response).not.toHaveProperty('code');
        expect(user.update).not.toHaveBeenCalled();
    });
    it('não envia para conta inexistente', async () => {
        user.findUnique.mockResolvedValue(null);
        await expect(new AuthService().forgotPassword(email)).rejects.toThrow('Usuário não encontrado.');
        expect(reset.upsert).not.toHaveBeenCalled();
        expect(sendPasswordResetCode).not.toHaveBeenCalled();
    });
    it('reenvio substitui o desafio anterior e reinicia tentativas', async () => {
        const service = new AuthService();
        const first = await service.forgotPassword(email);
        const second = await service.forgotPassword(email);
        expect(second.verificationId).not.toBe(first.verificationId);
        const write = reset.upsert.mock.calls[1][0];
        expect(write.where).toEqual({ userId: 1 });
        expect(write.update).toEqual(write.create);
    });
    it('falha SMTP remove somente o desafio que não foi enviado', async () => {
        sendPasswordResetCode.mockRejectedValueOnce(new Error('SMTP failed'));
        await expect(new AuthService().forgotPassword(email)).rejects.toThrow('Não foi possível enviar o email de recuperação.');
        expect(reset.deleteMany).toHaveBeenCalledWith({ where: { verificationId: expect.any(String) } });
    });
    it('código correto é consumido atomicamente e atualiza a senha', async () => {
        await new AuthService().resetPassword(id, code, password, password);
        expect(reset.deleteMany).toHaveBeenCalledWith({ where: { verificationId: id, tokenHash: digest(), expiresAt: { gt: expect.any(Date) } } });
        expect(user.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { passwordHash: expect.stringMatching(/^\$2[ab]\$/) } });
        expect(sendPasswordChanged).toHaveBeenCalledWith(email);
    });
    it('código incorreto mantém tentativa contabilizada e não altera a senha', async () => {
        await expect(new AuthService().resetPassword(id, '999999', password, password)).rejects.toThrow('Código de recuperação inválido ou expirado.');
        expect(reset.updateMany).toHaveBeenCalledWith({ where: { verificationId: id, attempts: { lt: 5 }, expiresAt: { gt: expect.any(Date) } }, data: { attempts: { increment: 1 } } });
        expect(reset.deleteMany).not.toHaveBeenCalled();
        expect(user.update).not.toHaveBeenCalled();
    });
    it('recusa desafio expirado, consumido ou com tentativas esgotadas', async () => {
        reset.updateMany.mockResolvedValue({ count: 0 });
        await expect(new AuthService().resetPassword(id, code, password, password)).rejects.toThrow('Código de recuperação inválido ou expirado.');
        expect(user.update).not.toHaveBeenCalled();
    });
    it('não permite consumo concorrente do mesmo código', async () => {
        reset.deleteMany.mockResolvedValue({ count: 0 });
        await expect(new AuthService().resetPassword(id, code, password, password)).rejects.toThrow('Código de recuperação inválido ou expirado.');
        expect(user.update).not.toHaveBeenCalled();
    });
    it('código de cadastro não pode ser usado na recuperação', async () => {
        reset.findUnique.mockResolvedValue({ userId: 1, user: { email }, tokenHash: createHmac('sha256', process.env.JWT_SECRET).update(`${id}:${email}:${code}`).digest('hex') });
        await expect(new AuthService().resetPassword(id, code, password, password)).rejects.toThrow();
        expect(user.update).not.toHaveBeenCalled();
    });
    it.each([['curta', 'curta'], [password, 'diferente'], ['á'.repeat(37), 'á'.repeat(37)]])('valida senha antes de acessar banco', async (value, confirmation) => {
        await expect(new AuthService().resetPassword(id, code, value, confirmation)).rejects.toThrow();
        expect(reset.updateMany).not.toHaveBeenCalled();
    });
});
