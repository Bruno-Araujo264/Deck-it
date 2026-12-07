import type { Response } from 'express';
import type { AuthRequest } from '../middlewares/authMiddleware.js';
import { StatisticsService } from '../services/statisticsService.js';

const statisticsService = new StatisticsService();
const VALID_RANGES = new Set(['7d', '30d', '90d', '1y']);

export class StatisticsController {
  public async getDashboard(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json({ error: 'Não autorizado.' });

      const rawGameId = req.query.gameId;
      const gameId = rawGameId === undefined ? undefined : Number(rawGameId);
      if (gameId !== undefined && (!Number.isSafeInteger(gameId) || gameId <= 0)) {
        return res.status(400).json({ error: 'gameId inválido.' });
      }

      const range = req.query.range ? String(req.query.range) : '30d';
      if (!VALID_RANGES.has(range)) {
        return res.status(400).json({ error: 'Período inválido.' });
      }

      const dashboard = await statisticsService.getDashboard(
        userId,
        gameId,
        range as '7d' | '30d' | '90d' | '1y',
      );
      return res.status(200).json(dashboard);
    } catch (error: unknown) {
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Erro ao carregar as estatísticas.',
      });
    }
  }
}
