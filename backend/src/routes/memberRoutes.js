import { Router } from 'express';
import {
  getMemberProfile,
  toggleFollow,
  toggleBlock,
} from '../controllers/memberController.js';
import { optionalAuth, requireAuth } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Member router ready' });
});

router.get('/:loginId', optionalAuth, getMemberProfile);
router.post('/:loginId/follow', requireAuth, toggleFollow);
router.post('/:loginId/block', requireAuth, toggleBlock);

export default router;
