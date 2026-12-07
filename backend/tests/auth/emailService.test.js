import { jest } from '@jest/globals';
const sendMail = jest.fn();
const createTransport = jest.fn(() => ({ sendMail }));
jest.unstable_mockModule('nodemailer', () => ({ default: { createTransport } }));
const { EmailService } = await import('../../src/services/emailService.js');
describe('EmailService via SMTP', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        process.env.SMTP_HOST = 'smtp.gmail.com';
        process.env.SMTP_PORT = '465';
        process.env.SMTP_USER = 'deckit@gmail.com';
        process.env.SMTP_PASS = 'test-app-password';
        process.env.EMAIL_FROM = 'Deck-it <deckit@gmail.com>';
        delete process.env.PASSWORD_RESET_URL;
        sendMail.mockResolvedValue({ accepted: ['user@example.com'], rejected: [] });
    });
    it('envia código de cadastro com TLS e credenciais SMTP, sem dados de perfil', async () => {
        await new EmailService().sendRegistrationCode('user@example.com', '012345');
        expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
            host: 'smtp.gmail.com', port: 465, secure: true,
            auth: { user: 'deckit@gmail.com', pass: 'test-app-password' },
            tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
            disableFileAccess: true, disableUrlAccess: true,
        }));
        expect(sendMail).toHaveBeenCalledWith({
            from: 'Deck-it <deckit@gmail.com>', to: 'user@example.com',
            subject: 'Código de cadastro — Deck-it',
            text: expect.stringContaining('012345'),
        });
        expect(sendMail.mock.calls[0][0].text).toContain('10 minutos');
    });
    it('exige STARTTLS na porta 587', async () => {
        process.env.SMTP_PORT = '587';
        await new EmailService().sendRegistrationCode('user@example.com', '012345');
        expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false, requireTLS: true }));
    });
    it('reutiliza o transportador entre envios da mesma instância', async () => {
        const service = new EmailService();
        await service.sendRegistrationCode('user@example.com', '012345');
        await service.sendPasswordChanged('user@example.com');
        expect(createTransport).toHaveBeenCalledTimes(1);
        expect(sendMail).toHaveBeenCalledTimes(2);
        expect(sendMail.mock.calls[1][0].subject).toBe('Sua senha foi alterada — Deck-it');
    });
    it('envia código de recuperação sem URL ou domínio do frontend', async () => {
        await new EmailService().sendPasswordResetCode('user@example.com', '012345');
        const message = sendMail.mock.calls[0][0];
        expect(message.text).toContain('012345');
        expect(message.text).toContain('10 minutos');
        expect(message.text).not.toContain('http');
        expect(message.html).toBeUndefined();
    });
    it('oculta detalhes de autenticação retornados pelo servidor SMTP', async () => {
        sendMail.mockRejectedValueOnce(new Error('AUTH failed: secret credentials'));
        await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow('Não foi possível enviar o email.');
    });
    it('trata destinatário rejeitado como falha de envio', async () => {
        sendMail.mockResolvedValueOnce({ accepted: [], rejected: ['user@example.com'] });
        await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow('Não foi possível enviar o email.');
    });
    it.each(['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM'])('não envia sem %s configurado', async (key) => {
        delete process.env[key];
        await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow('Configuração de email inválida.');
        expect(sendMail).not.toHaveBeenCalled();
        expect(createTransport).not.toHaveBeenCalled();
    });
    it.each(['abc', '0', '65536', '465.5'])('recusa porta SMTP inválida: %s', async (port) => {
        process.env.SMTP_PORT = port;
        await expect(new EmailService().sendPasswordChanged('user@example.com')).rejects.toThrow('Configuração de email inválida.');
        expect(createTransport).not.toHaveBeenCalled();
    });
    it('recusa quebra de linha no remetente e destinatário inválido', async () => {
        process.env.EMAIL_FROM = 'Deck-it <deckit@gmail.com>\r\nBcc: other@example.com';
        await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow('Configuração de email inválida.');
        process.env.EMAIL_FROM = 'Deck-it <deckit@gmail.com>';
        await expect(new EmailService().sendRegistrationCode('invalid-address', '012345')).rejects.toThrow('Configuração de email inválida.');
        expect(sendMail).not.toHaveBeenCalled();
    });
});
