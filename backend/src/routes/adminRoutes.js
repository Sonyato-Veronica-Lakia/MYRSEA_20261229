import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/status', requireAuth, requireAdmin, (req, res) => {
  sendSuccess(res, { message: 'Admin router ready' });
});

export default router;
