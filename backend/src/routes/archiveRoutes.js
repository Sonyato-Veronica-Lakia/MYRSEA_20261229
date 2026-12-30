import { Router } from 'express';
import {
  getArchiveGenres,
  createArchiveWork,
  getArchiveWorks,
  getArchiveWorkDetail,
  upsertArchiveReview,
  deleteArchiveWork,
  updateArchiveWork,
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
  getEditHistory,
} from '../controllers/archiveEditController.js';
import {
  getPersonRoles,
  addWorkCredit,
  addWorkToSeries,
  unlockHiddenArchive,
  verifyArchiveAccess,
} from '../controllers/archiveLinkController.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { uploadArchiveInlineImage } from '../middlewares/archiveUploadMiddleware.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 1) 고정 경로 우선 선언
router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'MYЯSEA Archive router ready' });
});
router.get('/genres', getArchiveGenres);
router.get('/roles', getPersonRoles);

// 히든 아카이브 이스터에그 진입 해금 및 서버 측 상태 검증
router.post('/unlock', optionalAuth, unlockHiddenArchive);
router.get('/verify-access', optionalAuth, verifyArchiveAccess);

// 아카이브 본문 에디터 중간 이미지 업로드
router.post('/upload-image', requireAuth, uploadArchiveInlineImage, (req, res, next) => {
  if (!req.file) {
    return next(new AppError(400, '업로드할 이미지 파일이 필요합니다.'));
  }
  const imageUrl = `/uploads/archive/${req.file.filename}`;
  sendSuccess(res, {
    statusCode: 201,
    message: '아카이브 본문 이미지가 업로드되었습니다.',
    data: { imageUrl },
  });
});

// 2) 작품, 크레딧 및 작품 평가
router.get('/works', optionalAuth, getArchiveWorks);
router.post('/works', requireAuth, createArchiveWork);
router.get('/works/:workId', optionalAuth, getArchiveWorkDetail);
router.patch('/works/:workId', requireAuth, updateArchiveWork);
router.post('/works/:workId/credits', requireAuth, addWorkCredit);
router.post('/works/:workId/reviews', requireAuth, upsertArchiveReview);
router.delete('/works/:workId', requireAuth, deleteArchiveWork);

// 3) 인물
router.get('/persons', optionalAuth, getArchivePersons);
router.post('/persons', requireAuth, createArchivePerson);
router.get('/persons/:personId', optionalAuth, getArchivePersonDetail);

// 4) 시리즈 및 소속 작품 연결
router.get('/series', optionalAuth, getArchiveSeriesList);
router.post('/series', requireAuth, createArchiveSeries);
router.get('/series/:seriesId', optionalAuth, getArchiveSeriesDetail);
router.post('/series/:seriesId/works', requireAuth, addWorkToSeries);

// 5) 정보 수정 제안, 2단계 검토 및 변경 이력 조회
router.get('/history/:targetType/:targetId', optionalAuth, getEditHistory);
router.get('/edit-requests', optionalAuth, getEditRequests);
router.post('/edit-requests', requireAuth, createEditRequest);
router.patch('/edit-requests/:editRequestId/author-review', requireAuth, reviewByAuthor);
router.patch('/edit-requests/:editRequestId/admin-review', requireAuth, requireAdmin, reviewByAdmin);

export default router;

