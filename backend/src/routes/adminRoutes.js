import { Router } from 'express';
import {
  getAdminReports,
  processReport,
  getAdminSanctions,
  createSanction,
  releaseSanction,
  hideArchiveReview,
  issueArchiveWarning,
} from '../controllers/adminController.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 관리자 라우터 전체에 로그인 + 관리자 권한 필수 적용
router.use(requireAuth, requireAdmin);

router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Admin router ready' });
});

// 신고 관리
router.get('/reports', getAdminReports);
router.patch('/reports/:reportId', processReport);

// 회원 제재 관리
router.get('/sanctions', getAdminSanctions);
router.post('/sanctions', createSanction);
router.patch('/sanctions/:sanctionId/release', releaseSanction);

// 아카이브 부적절 평가 숨김
router.patch('/archive/reviews/:reviewId/hide', hideArchiveReview);
router.post('/archive/warnings', issueArchiveWarning);

export default router;
