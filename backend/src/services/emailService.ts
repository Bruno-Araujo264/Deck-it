import { z } from 'zod';
import nodemailer, { type Transporter, type SMTPSentMessageInfo, type SMTPTransportOptions } from 'nodemailer';
import { passwordResetUrl } from './authValidation.js';

const smtpConfigSchema = z.object({
  host: z.string().trim().min(1).regex(/^[a-zA-Z0-9.-]+$/),
  port: z.number().int().min(1).max(65535),
  user: z.email(),
  pass: z.string().min(1).refine((value) => value.trim().length > 0),
});

/** Emails transacionais: nunca incluir senha, CPF ou dados de perfil. */
export class EmailService {
  private transporter: Transporter<SMTPSentMessageInfo, SMTPTransportOptions> | undefined;

  private async send(to: string, subject: string, text: string): Promise<void> {
    const parsed = smtpConfigSchema.safeParse({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      user: process.env.SMTP_USER?.trim(),
      pass: process.env.SMTP_PASS,
    });
    const from = process.env.EMAIL_FROM?.trim();
    const fromAddress = from?.match(/^[^<>]+<([^<>]+)>$/)?.[1]?.trim() ?? from;
    if (!parsed.success || !from || /[\r\n]/.test(from) || !z.email().safeParse(fromAddress).success || !z.email().safeParse(to).success) {
      throw new Error('Configuração de email inválida.');
    }
    try {
      const config = parsed.data;
      this.transporter ??= nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.port === 465,
        requireTLS: config.port !== 465,
        auth: { user: config.user, pass: config.pass },
        tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      const result = await this.transporter.sendMail({ from, to, subject, text });
      if (!result.accepted?.length || result.rejected?.length) throw new Error('Email delivery failed');
    } catch {
      // Não propagar credenciais ou respostas detalhadas do servidor SMTP.
      throw new Error('Não foi possível enviar o email.');
    }
  }

  async sendRegistrationCode(email: string, code: string): Promise<void> {
    await this.send(email, 'Código de cadastro — Deck-it',
      `Seu código de cadastro no Deck-it é: ${code}\nDigite este código para concluir seu cadastro. Ele expira em 10 minutos e só pode ser usado uma vez. Não compartilhe este código. Se você não solicitou o cadastro, ignore este email.`);
  }

  async sendPasswordReset(email: string, token: string): Promise<void> {
    const url = passwordResetUrl();
    // Fragmento evita exposição do token em logs de acesso e no Referer.
    url.hash = new URLSearchParams({ token }).toString();
    await this.send(email, 'Recuperação de senha — Deck-it',
      `Para redefinir sua senha, acesse: ${url.toString()}\nO link é de uso único e expira em 15 minutos. Se você não solicitou esta alteração, ignore este email. Nunca compartilhe este link.`);
  }

  async sendPasswordChanged(email: string): Promise<void> {
    await this.send(email, 'Sua senha foi alterada — Deck-it',
      'Sua senha do Deck-it foi alterada. Se você não realizou esta alteração, entre em contato com o suporte e solicite a recuperação da conta.');
  }
}
