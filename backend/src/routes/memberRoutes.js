import { Router } from 'express';
import {
  getMemberProfile,
  toggleFollow,
  toggleBlock,
} from '../controllers/memberController.js';
import {
  getMySettings,
  updateMyProfile,
  changeMyPassword,
  withdrawMyAccount,
} from '../controllers/memberSettingController.js';
import { optionalAuth, requireAuth } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 1) 고정 경로 우선 선언 (동적 경로 /:loginId 보다 반드시 먼저 선언)
router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Member router ready' });
});
router.get('/me/settings', requireAuth, getMySettings);
router.patch('/me/profile', requireAuth, updateMyProfile);
router.patch('/me/password', requireAuth, changeMyPassword);
router.delete('/me', requireAuth, withdrawMyAccount);

// 2) 회원 프로필 및 팔로우/차단
router.get('/:loginId', optionalAuth, getMemberProfile);
router.post('/:loginId/follow', requireAuth, toggleFollow);
router.post('/:loginId/block', requireAuth, toggleBlock);

export default router;
