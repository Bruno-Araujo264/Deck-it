import { jest } from '@jest/globals';
import { EmailService } from '../../src/services/emailService.js';

describe('EmailService', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<(...args: any[]) => Promise<any>>();
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    process.env.RESEND_API_KEY = 'test-key';
    process.env.EMAIL_FROM = 'Deck-it <security@example.com>';
    process.env.PASSWORD_RESET_URL = 'https://deckit.example/reset-password';
    fetchMock.mockResolvedValue({ ok: true });
  });
  afterAll(() => { global.fetch = originalFetch; });

  it('envia link apenas para URL configurada, sem senha ou dados de perfil', async () => {
    await new EmailService().sendPasswordReset('user@example.com', 'a'.repeat(64));
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    const message = JSON.parse(options.body);
    expect(message.to).toEqual(['user@example.com']);
    expect(message.text).toContain('https://deckit.example/reset-password#token=' + 'a'.repeat(64));
    expect(message.text).toContain('15 minutos');
    expect(options.signal).toBeDefined();
  });

  it('envia código e validade de cadastro sem dados de perfil', async () => {
    await new EmailService().sendRegistrationCode('user@example.com', '012345');
    const message = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(message.subject).toContain('Deck-it');
    expect(message.text).toContain('012345');
    expect(message.text).toContain('10 minutos');
    expect(message.html).toBeUndefined();
  });

  it('oculta erros e respostas do provedor', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401 });
    await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow('Não foi possível enviar o email.');
  });

  it('falha sem configuração e não chama o provedor', async () => {
    delete process.env.RESEND_API_KEY;
    await expect(new EmailService().sendRegistrationCode('user@example.com', '012345')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
