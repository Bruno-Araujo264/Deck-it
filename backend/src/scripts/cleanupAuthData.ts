import prisma from '../db/client.js';

// Agendar a cada hora para remover desafios e tokens expirados.
try {
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await prisma.registrationVerification.deleteMany({ where: { expiresAt: { lte: new Date() } } });
} finally {
  await prisma.$disconnect();
}
