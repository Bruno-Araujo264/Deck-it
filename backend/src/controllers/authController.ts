import type { Request, Response } from 'express';
import { AuthService } from '../services/authService.js';
import { normalizeEmail } from '../services/authValidation.js';

const authService = new AuthService();

export class AuthController {
  public async requestRegistrationCode(req: Request, res: Response) {
    try {
      const result = await authService.requestRegistrationCode(req.body?.email);
      return res.status(200).json({ message: 'Código enviado para o seu e-mail.', ...result });
    } catch (error: any) {
      return res.status(400).json({ error: error.message || 'Erro ao enviar código de cadastro.' });
    }
  }

  public async forgotPassword(req: Request, res: Response) {
    try {
      const email = normalizeEmail(req.body?.email);
      const result = await authService.forgotPassword(email);
      return res.status(200).json({ message: 'Código de recuperação enviado para o seu e-mail.', ...result });
    } catch (error: any) {
      return res.status(400).json({ error: error.message || 'Erro ao recuperar senha.' });
    }
  }

  public async resetPassword(req: Request, res: Response) {
    try {
      const { verificationId, code, password, passwordConfirmation } = req.body || {};
      await authService.resetPassword(verificationId, code, password, passwordConfirmation);
      return res.status(200).json({ message: 'Senha redefinida com sucesso. Faça login novamente.' });
    } catch (error: any) {
      return res.status(400).json({ error: error.message || 'Erro ao redefinir senha.' });
    }
  }

  public async register(req: Request, res: Response) {
    try {
      const { email, password, acceptedTerms, nickname, cpf, verificationId, code } = req.body || {};

      if (!email || !password) {
        return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
      }

      if (acceptedTerms !== true) {
        return res.status(400).json({ error: 'Você deve aceitar os termos de uso para se cadastrar.' });
      }

      const result = await authService.register(email, password, acceptedTerms, nickname, cpf, verificationId, code);
      return res.status(201).json({
        message: 'Usuário registrado com sucesso!',
        ...result,
      });
    } catch (error: any) {
      return res.status(400).json({ error: error.message || 'Erro ao registrar usuário.' });
    }
  }

  public async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body || {};

      if (!email || !password) {
        return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
      }

      const result = await authService.login(email, password);
      return res.status(200).json({
        message: 'Login realizado com sucesso!',
        ...result,
      });
    } catch (error: any) {
      return res.status(401).json({ error: error.message || 'Erro na autenticação.' });
    }
  }
}
