import { jest } from '@jest/globals';
import { createHmac } from 'node:crypto';
const user = { findUnique: jest.fn(), create: jest.fn() };
const verification = { upsert: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() };
const tx = { user, registrationVerification: verification };
jest.unstable_mockModule('../../src/db/client.js', () => ({ default: { ...tx,
        $transaction: async (callback) => callback(tx),
    } }));
const sendRegistrationCode = jest.fn();
jest.unstable_mockModule('../../src/services/emailService.js', () => ({ EmailService: class {
        sendRegistrationCode = sendRegistrationCode;
    } }));
const { AuthService } = await import('../../src/services/authService.js');
const id = 'a'.repeat(64);
const email = 'novo@deckit.com';
const password = 'UmaSenhaForte123!';
const code = '012345';
const digest = () => createHmac('sha256', process.env.JWT_SECRET).update(`${id}:${email}:${code}`).digest('hex');
describe('Cadastro exige confirmação de email', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        process.env.JWT_SECRET = 'unit-test-secret';
        sendRegistrationCode.mockResolvedValue(undefined);
        user.findUnique.mockResolvedValue(null);
        user.create.mockResolvedValue({ id: 1, email, acceptedTerms: true });
        verification.updateMany.mockResolvedValue({ count: 1 });
        verification.deleteMany.mockResolvedValue({ count: 1 });
        verification.findUnique.mockImplementation(async () => ({ id, email, codeHash: digest(), attempts: 1, expiresAt: new Date(Date.now() + 60000) }));
    });
    it('envia código de seis dígitos sem criar usuário nem emitir JWT', async () => {
        const result = await new AuthService().requestRegistrationCode(' NOVO@deckit.com ');
        expect(result).toEqual({ verificationId: expect.stringMatching(/^[a-f0-9]{64}$/) });
        const [recipient, sentCode] = sendRegistrationCode.mock.calls[0];
        expect(recipient).toBe(email);
        expect(sentCode).toMatch(/^\d{6}$/);
        const data = verification.upsert.mock.calls[0][0].create;
        expect(data.codeHash).toBe(createHmac('sha256', process.env.JWT_SECRET).update(`${result.verificationId}:${email}:${sentCode}`).digest('hex'));
        expect(data.expiresAt.getTime() - Date.now()).toBeGreaterThan(590000);
        expect(user.create).not.toHaveBeenCalled();
        expect(result).not.toHaveProperty('token');
    });
    it('falha no envio invalida o desafio e impede cadastro', async () => {
        sendRegistrationCode.mockRejectedValueOnce(new Error('email unavailable'));
        await expect(new AuthService().requestRegistrationCode(email)).rejects.toThrow();
        expect(verification.deleteMany).toHaveBeenCalledWith({ where: { id: expect.any(String) } });
        expect(user.create).not.toHaveBeenCalled();
    });
    it('recusa cadastro sem código antes de criar usuário', async () => {
        await expect(new AuthService().register(email, password, true)).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(user.create).not.toHaveBeenCalled();
    });
    it('cria usuário e JWT somente com código válido e consome a confirmação', async () => {
        const result = await new AuthService().register(email, password, true, undefined, undefined, id, code);
        expect(verification.deleteMany).toHaveBeenCalledWith({ where: { id, codeHash: digest(), expiresAt: { gt: expect.any(Date) } } });
        expect(user.create).toHaveBeenCalledWith({ data: expect.objectContaining({ email, passwordHash: expect.any(String), acceptedTerms: true }) });
        expect(result.user.id).toBe(1);
        expect(result.token).toEqual(expect.any(String));
    });
    it('recusa código errado e mantém a tentativa contabilizada', async () => {
        await expect(new AuthService().register(email, password, true, undefined, undefined, id, '999999')).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(verification.updateMany).toHaveBeenCalledWith({ where: { id, email, attempts: { lt: 5 }, expiresAt: { gt: expect.any(Date) } }, data: { attempts: { increment: 1 } } });
        expect(user.create).not.toHaveBeenCalled();
        expect(verification.deleteMany).not.toHaveBeenCalled();
    });
    it('recusa desafio indisponível para confirmação', async () => {
        verification.updateMany.mockResolvedValue({ count: 0 });
        await expect(new AuthService().register(email, password, true, undefined, undefined, id, code)).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(user.create).not.toHaveBeenCalled();
    });
    it('código de um email não autoriza cadastro de outro', async () => {
        await expect(new AuthService().register('outra@deckit.com', password, true, undefined, undefined, id, code)).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(user.create).not.toHaveBeenCalled();
    });
    it('reenvio substitui identificador e código anteriores', async () => {
        const service = new AuthService();
        const first = await service.requestRegistrationCode(email);
        const second = await service.requestRegistrationCode(email);
        expect(first.verificationId).not.toBe(second.verificationId);
        const request = verification.upsert.mock.calls[1][0];
        expect(request.where).toEqual({ email });
        expect(request.update).toEqual(request.create);
        expect(request.update.attempts).toBe(0);
        expect(request.update.id).toBe(second.verificationId);
    });
    it('email cadastrado não recebe novo código', async () => {
        user.findUnique.mockResolvedValue({ id: 1, email });
        await expect(new AuthService().requestRegistrationCode(email)).rejects.toThrow('E-mail já cadastrado.');
        expect(sendRegistrationCode).not.toHaveBeenCalled();
        expect(verification.upsert).not.toHaveBeenCalled();
    });
    it('impede consumo concorrente do mesmo código', async () => {
        verification.deleteMany.mockResolvedValue({ count: 0 });
        await expect(new AuthService().register(email, password, true, undefined, undefined, id, code)).rejects.toThrow('Código de verificação inválido ou expirado.');
        expect(user.create).not.toHaveBeenCalled();
    });
    it('recusa cadastro sem aceite dos termos', async () => {
        await expect(new AuthService().register(email, password, false)).rejects.toThrow('Você deve aceitar os termos de uso para se cadastrar.');
        expect(user.create).not.toHaveBeenCalled();
    });
});
