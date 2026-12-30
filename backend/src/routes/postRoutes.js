import { Router } from 'express';
import {
  createPost,
  getPosts,
  getPostDetail,
  deletePost,
  updatePost,
  searchAll,
} from '../controllers/postController.js';
import {
  getCommentsByPost,
  createComment,
  deleteComment,
  updateComment,
} from '../controllers/commentController.js';
import {
  togglePostLike,
  togglePostSave,
  getMySavedPosts,
} from '../controllers/interactionController.js';
import { optionalAuth, requireAuth } from '../middlewares/authMiddleware.js';
import { uploadPostImages } from '../middlewares/uploadMiddleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

// 1) 고정 경로 우선 선언
router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'Post router ready' });
});
router.get('/search', optionalAuth, searchAll);
router.get('/saved/me', requireAuth, getMySavedPosts);

// 2) 게시물 CRUD
router.get('/', optionalAuth, getPosts);
router.post('/', requireAuth, uploadPostImages, createPost);
router.get('/:postId', optionalAuth, getPostDetail);
router.delete('/:postId', requireAuth, deletePost);
router.patch('/:postId', requireAuth, uploadPostImages, updatePost);
router.patch('/:postId/comments/:commentId', requireAuth, updateComment);

// 3) 좋아요 및 저장 토글
router.post('/:postId/like', requireAuth, togglePostLike);
router.post('/:postId/save', requireAuth, togglePostSave);

// 4) 댓글 및 1단계 대댓글 CRUD
router.get('/:postId/comments', optionalAuth, getCommentsByPost);
router.post('/:postId/comments', requireAuth, createComment);
router.delete('/:postId/comments/:commentId', requireAuth, deleteComment);

export default router;
