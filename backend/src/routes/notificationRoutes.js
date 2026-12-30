import { Router } from 'express';
import {
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/notificationController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 고정 경로 우선 선언
router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Notification router ready' });
});
router.get('/unread-count', requireAuth, getUnreadNotificationCount);
router.patch('/read-all', requireAuth, markAllNotificationsRead);

// 목록 및 단건 읽음 처리
router.get('/', requireAuth, getMyNotifications);
router.patch('/:notificationId/read', requireAuth, markNotificationRead);

export default router;
