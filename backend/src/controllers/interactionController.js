//게시물 좋아요 토글(트랜잭션으로 LIKE_COUNT 동기화), 게시물 저장 토글, 본인 저장 게시물 목록 조회를 처리합니다.


import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

/**
 * 1. 게시물 좋아요 토글 (회원당 1회)
 * POST /api/posts/:postId/like
 */
export async function togglePostLike(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    const memberId = req.user.userId;

    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }

    const resultData = await withTransaction(async (conn) => {
      const postRes = await conn.execute(
        `SELECT POST_ID, POST_STATUS, LIKE_COUNT FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );

      if (postRes.rows.length === 0 || postRes.rows[0].POST_STATUS !== 'ACTIVE') {
        throw new AppError(404, '존재하지 않거나 삭제된 게시물입니다.');
      }

      const likeCheck = await conn.execute(
        `SELECT LIKE_ID FROM MYR_LIKES WHERE POST_ID = :postId AND MEMBER_ID = :memberId`,
        { postId, memberId }
      );

      let liked;
      if (likeCheck.rows.length > 0) {
        // 이미 좋아요 상태 -> 취소
        await conn.execute(
          `DELETE FROM MYR_LIKES WHERE LIKE_ID = :likeId`,
          { likeId: likeCheck.rows[0].LIKE_ID }
        );
        await conn.execute(
          `UPDATE MYR_POSTS
           SET LIKE_COUNT = CASE WHEN LIKE_COUNT > 0 THEN LIKE_COUNT - 1 ELSE 0 END
           WHERE POST_ID = :postId`,
          { postId }
        );
        liked = false;
      } else {
        // 좋아요 등록 (MYR_LIKES_SEQ 사용)
        await conn.execute(
          `INSERT INTO MYR_LIKES (LIKE_ID, POST_ID, MEMBER_ID, CREATED_AT)
           VALUES (MYR_LIKES_SEQ.NEXTVAL, :postId, :memberId, SYSTIMESTAMP)`,
          { postId, memberId }
        );
        await conn.execute(
          `UPDATE MYR_POSTS
           SET LIKE_COUNT = LIKE_COUNT + 1
           WHERE POST_ID = :postId`,
          { postId }
        );
        liked = true;
      }

      const updatedPost = await conn.execute(
        `SELECT LIKE_COUNT FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );

      return {
        postId,
        liked,
        likeCount: updatedPost.rows[0].LIKE_COUNT,
      };
    });

    sendSuccess(res, {
      message: resultData.liked ? '게시물에 좋아요를 눌렀습니다.' : '게시물 좋아요를 취소했습니다.',
      data: resultData,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 게시물 저장(북마크) 토글
 * POST /api/posts/:postId/save
 */
export async function togglePostSave(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    const memberId = req.user.userId;

    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }

    const saved = await withTransaction(async (conn) => {
      const postRes = await conn.execute(
        `SELECT POST_ID, POST_STATUS FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );

      if (postRes.rows.length === 0 || postRes.rows[0].POST_STATUS !== 'ACTIVE') {
        throw new AppError(404, '존재하지 않거나 삭제된 게시물입니다.');
      }

      const saveCheck = await conn.execute(
        `SELECT SAVED_POST_ID FROM MYR_SAVED_POSTS WHERE MEMBER_ID = :memberId AND POST_ID = :postId`,
        { memberId, postId }
      );

      if (saveCheck.rows.length > 0) {
        await conn.execute(
          `DELETE FROM MYR_SAVED_POSTS WHERE SAVED_POST_ID = :savedPostId`,
          { savedPostId: saveCheck.rows[0].SAVED_POST_ID }
        );
        return false;
      }

      await conn.execute(
        `INSERT INTO MYR_SAVED_POSTS (SAVED_POST_ID, MEMBER_ID, POST_ID, CREATED_AT)
         VALUES (MYR_SAVED_POSTS_SEQ.NEXTVAL, :memberId, :postId, SYSTIMESTAMP)`,
        { memberId, postId }
      );
      return true;
    });

    sendSuccess(res, {
      message: saved ? '게시물을 저장했습니다.' : '게시물 저장을 취소했습니다.',
      data: { postId, saved },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 내가 저장한 게시물 목록 조회 (본인 전용 열람)
 * GET /api/posts/saved/me
 */
export async function getMySavedPosts(req, res, next) {
  try {
    const memberId = req.user.userId;

    const result = await executeQuery(
      `SELECT
         sp.SAVED_POST_ID, sp.CREATED_AT AS SAVED_AT,
         p.POST_ID, p.POST_TYPE, p.TITLE, p.CONTENT, p.LINK_URL,
         p.VIEW_COUNT, p.LIKE_COUNT, p.COMMENT_COUNT, p.CREATED_AT,
         m.LOGIN_ID, m.USERNAME
       FROM MYR_SAVED_POSTS sp
       JOIN MYR_POSTS p ON sp.POST_ID = p.POST_ID
       JOIN MYR_MEMBERS m ON p.MEMBER_ID = m.MEMBER_ID
       WHERE sp.MEMBER_ID = :memberId
         AND p.POST_STATUS = 'ACTIVE'
       ORDER BY sp.CREATED_AT DESC`,
      { memberId }
    );

    sendSuccess(res, {
      message: '저장한 게시물 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}