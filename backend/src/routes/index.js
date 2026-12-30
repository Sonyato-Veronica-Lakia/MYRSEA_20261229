//모든 도메인 라우터를 /api 하위에 일괄 마운트합니다.

import { Router } from 'express';
import authRoutes from './authRoutes.js';
import memberRoutes from './memberRoutes.js';
import postRoutes from './postRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import archiveRoutes from './archiveRoutes.js';
import adminRoutes from './adminRoutes.js';
import { createReport, getMyReports } from '../controllers/reportController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/members', memberRoutes);
router.use('/posts', postRoutes);
router.use('/notifications', notificationRoutes);
router.use('/archive', archiveRoutes);
router.use('/admin', adminRoutes);

// 신고 API
router.post('/reports', requireAuth, createReport);
router.get('/reports/me', requireAuth, getMyReports);

export default router;
