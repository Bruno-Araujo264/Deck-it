import prisma from '../db/client.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { EmailService } from './emailService.js';
import { AuthInputError, normalizeEmail, validatePassword, passwordResetUrl } from './authValidation.js';
import { z } from 'zod';

export class AuthService {
  private emailService = new EmailService();

  private static generateToken(userId: number, email: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET não configurado.');
    }

    return jwt.sign({ userId, email }, secret, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    } as jwt.SignOptions);
  }

  private verificationHash(id: string, email: string, code: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET não configurado.');
    return createHmac('sha256', secret).update(`${id}:${email}:${code}`).digest('hex');
  }

  public async requestRegistrationCode(email: string) {
    email = normalizeEmail(email);
    if (await prisma.user.findUnique({ where: { email } })) throw new AuthInputError('E-mail já cadastrado.');
    const id = randomBytes(32).toString('hex');
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const data = { id, email, codeHash: this.verificationHash(id, email, code), attempts: 0, expiresAt: new Date(Date.now() + 10 * 60000) };
    // Um reenvio substitui o desafio anterior para este email.
    await prisma.registrationVerification.upsert({ where: { email }, create: data, update: data });
    try {
      await this.emailService.sendRegistrationCode(email, code);
    } catch {
      await prisma.registrationVerification.deleteMany({ where: { id } });
      throw new Error('Não foi possível enviar o código de cadastro.');
    }
    return { verificationId: id };
  }

  public async register(
    email: string, 
    passwordPlain: string, 
    acceptedTerms: boolean, 
    nickname?: string, 
    cpf?: string,
    verificationId?: string,
    code?: string
  ) {
    if (acceptedTerms !== true) {
      throw new AuthInputError('Você deve aceitar os termos de uso para se cadastrar.');
    }

    email = normalizeEmail(email);
    validatePassword(passwordPlain);
    if (!z.object({ nickname: z.string().trim().min(1).max(50).optional(), cpf: z.string().max(14).regex(/^[\d.-]+$/).optional() }).safeParse({ nickname, cpf }).success) {
      throw new AuthInputError('Dados de cadastro inválidos.');
    }

    const invalidCode = () => new AuthInputError('Código de verificação inválido ou expirado.');
    if (typeof verificationId !== 'string' || !/^[a-f0-9]{64}$/.test(verificationId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalidCode();
    const codeHash = this.verificationHash(verificationId, email, code);

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new AuthInputError('E-mail já cadastrado.');
    }

    if (cpf) {
      const existingCpf = await prisma.user.findUnique({
        where: { cpf },
      });
      if (existingCpf) {
        throw new AuthInputError('Este CPF já está cadastrado em outra conta.');
      }
    }

    // Validar configuração antes de persistir o usuário.
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET não configurado.');
    const passwordHash = await bcrypt.hash(passwordPlain, 12);

    const user = await prisma.$transaction(async (tx) => {
      // Incremento condicional bloqueia consumo concorrente e limita palpites do código.
      const attempted = await tx.registrationVerification.updateMany({
        where: { id: verificationId, email, attempts: { lt: 5 }, expiresAt: { gt: new Date() } },
        data: { attempts: { increment: 1 } },
      });
      if (attempted.count !== 1) return null;
      const challenge = await tx.registrationVerification.findUnique({ where: { id: verificationId } });
      if (!challenge || !timingSafeEqual(Buffer.from(challenge.codeHash, 'hex'), Buffer.from(codeHash, 'hex'))) return null;
      const consumed = await tx.registrationVerification.deleteMany({ where: { id: verificationId, codeHash, expiresAt: { gt: new Date() } } });
      if (consumed.count !== 1) return null;
      return tx.user.create({ data: {
        email, passwordHash, acceptedTerms: true, termsAcceptedAt: new Date(),
        ...(nickname ? { nickname } : {}), ...(cpf ? { cpf } : {}),
      } });
    });
    // O erro fora da transação preserva a contagem de tentativas incorretas.
    if (!user) throw invalidCode();
    const token = AuthService.generateToken(user.id, user.email);

    return {
      user: { 
        id: user.id, 
        email: user.email, 
        nickname: user.nickname,
        cpf: user.cpf,
        acceptedTerms: user.acceptedTerms,
        termsAcceptedAt: user.termsAcceptedAt
      },
      token,
    };
  }

  public async login(email: string, passwordPlain: string) {
    email = normalizeEmail(email);
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.passwordHash) {
      throw new Error('Credenciais inválidas.');
    }

    const isPasswordValid = await bcrypt.compare(passwordPlain, user.passwordHash);

    if (!isPasswordValid) {
      throw new Error('Credenciais inválidas.');
    }

    const token = AuthService.generateToken(user.id, user.email);

    return {
      user: { 
        id: user.id, 
        email: user.email, 
        nickname: user.nickname,
        cpf: user.cpf,
        acceptedTerms: user.acceptedTerms
      },
      token,
    };
  }

  public async forgotPassword(email: string): Promise<void> {
    email = normalizeEmail(email);
    passwordResetUrl(); // Configuração confiável; nunca usar Host/Origin da requisição.
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const now = new Date();
    const recipient = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { email }, select: { id: true, email: true, passwordHash: true } });
      if (!user?.passwordHash) throw new AuthInputError('Usuário não encontrado.');
      await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await tx.passwordResetToken.create({ data: {
        userId: user.id, tokenHash, expiresAt: new Date(now.getTime() + 15 * 60000),
      } });
      return user.email;
    });
    if (recipient) {
      try {
        await this.emailService.sendPasswordReset(recipient, token);
      } catch {
        await prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
        throw new Error('Não foi possível enviar o email de recuperação.');
      }
    }
  }

  public async resetPassword(token: string, password: string, confirmation: string): Promise<void> {
    validatePassword(password);
    if (password !== confirmation) throw new AuthInputError('A confirmação da senha não confere.');
    const invalid = () => new AuthInputError('Token inválido ou expirado.');
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw invalid();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const passwordHash = await bcrypt.hash(password, 12);
    const email = await prisma.$transaction(async (tx) => {
      const record = await tx.passwordResetToken.findUnique({ where: { tokenHash }, include: { user: { select: { email: true } } } });
      if (!record || record.expiresAt <= new Date()) throw invalid();
      const consumed = await tx.passwordResetToken.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
      if (consumed.count !== 1) throw invalid();
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.deleteMany({ where: { userId: record.userId } });
      return record.user.email;
    });
    await this.emailService.sendPasswordChanged(email).catch(() => undefined);
  }
}
