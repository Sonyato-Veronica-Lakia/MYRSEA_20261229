import { Router } from 'express';
import {
  getArchiveGenres,
  createArchiveWork,
  getArchiveWorks,
  getArchiveWorkDetail,
  upsertArchiveReview,
} from '../controllers/archiveWorkController.js';
import {
  createArchivePerson,
  getArchivePersons,
  getArchivePersonDetail,
  createArchiveSeries,
  getArchiveSeriesList,
  getArchiveSeriesDetail,
} from '../controllers/archiveEntityController.js';
import {
  createEditRequest,
  getEditRequests,
  reviewByAuthor,
  reviewByAdmin,
} from '../controllers/archiveEditController.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 1) 고정 경로 우선 선언
router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'MYЯSEA Archive router ready' });
});
router.get('/genres', getArchiveGenres);

// 2) 작품 및 작품 평가
router.get('/works', optionalAuth, getArchiveWorks);
router.post('/works', requireAuth, createArchiveWork);
router.get('/works/:workId', optionalAuth, getArchiveWorkDetail);
router.post('/works/:workId/reviews', requireAuth, upsertArchiveReview);

// 3) 인물
router.get('/persons', optionalAuth, getArchivePersons);
router.post('/persons', requireAuth, createArchivePerson);
router.get('/persons/:personId', optionalAuth, getArchivePersonDetail);

// 4) 시리즈
router.get('/series', optionalAuth, getArchiveSeriesList);
router.post('/series', requireAuth, createArchiveSeries);
router.get('/series/:seriesId', optionalAuth, getArchiveSeriesDetail);

// 5) 정보 수정 제안 및 2단계 검토 워크플로우
router.get('/edit-requests', optionalAuth, getEditRequests);
router.post('/edit-requests', requireAuth, createEditRequest);
router.patch('/edit-requests/:editRequestId/author-review', requireAuth, reviewByAuthor);
router.patch('/edit-requests/:editRequestId/admin-review', requireAuth, requireAdmin, reviewByAdmin);

export default router;
