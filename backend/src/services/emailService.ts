import { z } from 'zod';
import { passwordResetUrl } from './authValidation.js';

/** Emails transacionais: nunca incluir senha, CPF ou dados de perfil. */
export class EmailService {
  private async send(to: string, subject: string, text: string): Promise<void> {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from || /[\r\n]/.test(from) || !z.email().safeParse(to).success) {
      throw new Error('Configuração de email inválida.');
    }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, text }),
        signal: AbortSignal.timeout(2500),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Email delivery failed');
      await response.body?.cancel();
    } catch {
      // Não propagar respostas do provedor, destinatário, chave ou token.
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
