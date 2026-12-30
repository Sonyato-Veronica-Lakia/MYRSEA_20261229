//signupController.js와 loginController.js의 함수를 /api/auth 엔드포인트에 연결합니다.

import { Router } from 'express';
import {
  getActiveCategories,
  sendEmailVerification,
  verifyEmailCode,
  signup,
} from '../controllers/signupController.js';
import {
  login,
  getMe,
  logout,
  resetPassword,
} from '../controllers/loginController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Auth router ready' });
});

router.get('/categories', getActiveCategories);
router.post('/email/send', sendEmailVerification);
router.post('/email/verify', verifyEmailCode);
router.post('/signup', signup);
router.post('/login', login);
router.get('/me', requireAuth, getMe);
router.post('/logout', requireAuth, logout);
router.post('/password-reset', resetPassword);

export default router;
