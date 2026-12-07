import { Router } from 'express';
import { StatisticsController } from '../controllers/statisticsController.js';

const router = Router();
const statisticsController = new StatisticsController();

router.get('/dashboard', (req, res) => statisticsController.getDashboard(req, res));

export default router;
