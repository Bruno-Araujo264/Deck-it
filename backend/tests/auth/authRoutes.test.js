import { jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
jest.unstable_mockModule('../../src/db/client.js', () => ({ default: {} }));
const { default: router } = await import('../../src/routes/authRoutes.js');
const { AuthService } = await import('../../src/services/authService.js');
const { AuthInputError } = await import('../../src/services/authValidation.js');
const app = express();
app.use(express.json({ limit: '16kb' }));
app.use('/api/auth', router);
describe('Rotas de cadastro e recuperação de senha', () => {
    beforeEach(() => {
        jest.restoreAllMocks();
    });
    it('expõe recuperação pública sem token', async () => {
        const spy = jest.spyOn(AuthService.prototype, 'forgotPassword').mockResolvedValue({ verificationId: 'a'.repeat(64) });
        const result = await request(app).post('/api/auth/forgot-password').send({ email: ' USER@example.com ' });
        expect(result.status).toBe(200);
        expect(spy).toHaveBeenCalledWith('user@example.com');
        expect(result.body).toEqual({ message: 'Código de recuperação enviado para o seu e-mail.', verificationId: 'a'.repeat(64) });
    });
    it('envia código de cadastro sem autenticar ou criar conta', async () => {
        const spy = jest.spyOn(AuthService.prototype, 'requestRegistrationCode').mockResolvedValue({ verificationId: 'a'.repeat(64) });
        const result = await request(app).post('/api/auth/register/request-code').send({ email: 'user@example.com' });
        expect(result.status).toBe(200);
        expect(result.body).toEqual({ message: 'Código enviado para o seu e-mail.', verificationId: 'a'.repeat(64) });
        expect(spy).toHaveBeenCalledWith('user@example.com');
        expect(result.body.token).toBeUndefined();
        expect(result.body.user).toBeUndefined();
    });
    it('permite redefinir sem sessão e não emite JWT', async () => {
        const spy = jest.spyOn(AuthService.prototype, 'resetPassword').mockResolvedValue();
        const body = { verificationId: 'a'.repeat(64), code: '012345', password: 'UmaSenhaLonga123!', passwordConfirmation: 'UmaSenhaLonga123!' };
        const result = await request(app).post('/api/auth/reset-password').send(body);
        expect(result.status).toBe(200);
        expect(spy).toHaveBeenCalledWith(body.verificationId, body.code, body.password, body.passwordConfirmation);
        expect(result.body.token).toBeUndefined();
    });
    it('mapeia código expirado para 400', async () => {
        jest.spyOn(AuthService.prototype, 'resetPassword').mockRejectedValue(new AuthInputError('Código de recuperação inválido ou expirado.'));
        const result = await request(app).post('/api/auth/reset-password').send({ verificationId: 'a'.repeat(64), code: '012345' });
        expect(result.status).toBe(400);
        expect(result.body).toEqual({ error: 'Código de recuperação inválido ou expirado.' });
    });
    it('não aceita o contrato antigo de token por link', async () => {
        const result = await request(app).post('/api/auth/reset-password').send({ token: 'a'.repeat(64), password: 'senha6', passwordConfirmation: 'senha6' });
        expect(result.status).toBe(400);
        expect(result.body).toEqual({ error: 'Código de recuperação inválido ou expirado.' });
    });
    it('encaminha código e identificador ao concluir cadastro', async () => {
        const resultMock = { user: { id: 1, email: 'user@example.com' }, token: 'jwt' };
        const spy = jest.spyOn(AuthService.prototype, 'register').mockResolvedValue(resultMock);
        const body = { email: 'user@example.com', password: 'UmaSenhaLonga123!', acceptedTerms: true, verificationId: 'a'.repeat(64), code: '012345' };
        const result = await request(app).post('/api/auth/register').send(body);
        expect(result.status).toBe(201);
        expect(spy).toHaveBeenCalledWith(body.email, body.password, true, undefined, undefined, body.verificationId, body.code);
    });
    it('cadastro sem confirmação não recebe conta nem JWT', async () => {
        jest.spyOn(AuthService.prototype, 'register').mockRejectedValue(new AuthInputError('Código de verificação inválido ou expirado.'));
        const result = await request(app).post('/api/auth/register').send({ email: 'user@example.com', password: 'UmaSenhaLonga123!', acceptedTerms: true });
        expect(result.status).toBe(400);
        expect(result.body).toEqual({ error: 'Código de verificação inválido ou expirado.' });
    });
});
