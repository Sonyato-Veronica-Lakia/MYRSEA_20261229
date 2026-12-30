//게시물의 댓글과 1단계 대댓글 조회, 작성(1단계 깊이 검증 + COMMENT_COUNT 갱신), 
//삭제(COMMENT_STATUS = 'DELETED' + COMMENT_COUNT 차감)를 처리합니다.

import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

/**
 * 1. 게시물별 댓글 및 1단계 대댓글 목록 조회
 * GET /api/posts/:postId/comments
 */
export async function getCommentsByPost(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }

    const currentUserId = req.user?.userId || null;
    const binds = { postId };
    let blockFilterSql = '';

    if (currentUserId) {
      binds.currentUserId = currentUserId;
      blockFilterSql = `
        AND NOT EXISTS (
          SELECT 1 FROM MYR_BLOCKS b
          WHERE (b.BLOCKER_ID = :currentUserId AND b.BLOCKED_ID = c.MEMBER_ID)
             OR (b.BLOCKER_ID = c.MEMBER_ID AND b.BLOCKED_ID = :currentUserId)
        )
      `;
    }

    const result = await executeQuery(
      `SELECT
         c.COMMENT_ID, c.POST_ID, c.MEMBER_ID, m.LOGIN_ID, m.USERNAME, m.PROFILE_IMAGE,
         c.PARENT_COMMENT_ID,
         CASE
           WHEN c.COMMENT_STATUS = 'DELETED' THEN '삭제된 댓글입니다.'
           WHEN c.COMMENT_STATUS = 'HIDDEN' THEN '관리자에 의해 숨김 처리된 댓글입니다.'
           ELSE c.CONTENT
         END AS CONTENT,
         c.COMMENT_STATUS, c.CREATED_AT, c.UPDATED_AT
       FROM MYR_COMMENTS c
       JOIN MYR_MEMBERS m ON c.MEMBER_ID = m.MEMBER_ID
       WHERE c.POST_ID = :postId
         ${blockFilterSql}
       ORDER BY COALESCE(c.PARENT_COMMENT_ID, c.COMMENT_ID) ASC,
                CASE WHEN c.PARENT_COMMENT_ID IS NULL THEN 0 ELSE 1 END ASC,
                c.CREATED_AT ASC`,
      binds
    );

    sendSuccess(res, {
      message: '댓글 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 댓글 및 1단계 대댓글 작성
 * POST /api/posts/:postId/comments
 */
export async function createComment(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    const parentCommentId = req.body.parentCommentId ? Number(req.body.parentCommentId) : null;
    const content = req.body.content?.trim();

    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }
    if (!content) {
      throw new AppError(400, '댓글 내용을 입력해 주세요.');
    }
    if (content.length > 2000) {
      throw new AppError(400, '댓글은 최대 2000자까지 작성할 수 있습니다.');
    }

    const newCommentId = await withTransaction(async (conn) => {
      // 1) 대상 게시물 활성 상태 확인
      const postRes = await conn.execute(
        `SELECT POST_ID, MEMBER_ID, POST_STATUS FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );
      if (postRes.rows.length === 0 || postRes.rows[0].POST_STATUS !== 'ACTIVE') {
        throw new AppError(404, '존재하지 않거나 삭제된 게시물에는 댓글을 작성할 수 없습니다.');
      }

      // 2) 대댓글인 경우 1단계 제한 검증
      if (parentCommentId !== null) {
        if (!Number.isInteger(parentCommentId) || parentCommentId <= 0) {
          throw new AppError(400, '올바르지 않은 부모 댓글 번호입니다.');
        }

        const parentRes = await conn.execute(
          `SELECT COMMENT_ID, POST_ID, PARENT_COMMENT_ID, COMMENT_STATUS
           FROM MYR_COMMENTS
           WHERE COMMENT_ID = :parentCommentId`,
          { parentCommentId }
        );

        if (parentRes.rows.length === 0) {
          throw new AppError(404, '대상 부모 댓글이 존재하지 않습니다.');
        }

        const parent = parentRes.rows[0];
        if (parent.POST_ID !== postId) {
          throw new AppError(400, '다른 게시물의 댓글에는 답글을 작성할 수 없습니다.');
        }
        if (parent.COMMENT_STATUS !== 'ACTIVE') {
          throw new AppError(400, '삭제되거나 숨김 처리된 댓글에는 답글을 작성할 수 없습니다.');
        }
        if (parent.PARENT_COMMENT_ID !== null) {
          throw new AppError(400, '대댓글에는 다시 답글을 달 수 없습니다. (최대 1단계 제한)', 'MAX_COMMENT_DEPTH_EXCEEDED');
        }
      }

      // 3) 댓글 INSERT (MYR_COMMENTS_SEQ 사용)
      const insertRes = await conn.execute(
        `INSERT INTO MYR_COMMENTS (
           COMMENT_ID, POST_ID, MEMBER_ID, PARENT_COMMENT_ID, CONTENT,
           COMMENT_STATUS, CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_COMMENTS_SEQ.NEXTVAL, :postId, :memberId, :parentCommentId, :content,
           'ACTIVE', SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING COMMENT_ID INTO :commentId`,
        {
          postId,
          memberId: req.user.userId,
          parentCommentId,
          content,
          commentId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      // 4) 게시물 댓글 수 + 1
      await conn.execute(
        `UPDATE MYR_POSTS
         SET COMMENT_COUNT = COMMENT_COUNT + 1,
             UPDATED_AT = SYSTIMESTAMP
         WHERE POST_ID = :postId`,
        { postId }
      );

      return insertRes.outBinds.commentId[0];
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '댓글이 등록되었습니다.',
      data: { commentId: newCommentId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 댓글 삭제 (논리 삭제 및 게시물 댓글 수 차감)
 * DELETE /api/posts/:postId/comments/:commentId
 */
export async function deleteComment(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    const commentId = Number(req.params.commentId);

    if (!Number.isInteger(postId) || postId <= 0 || !Number.isInteger(commentId) || commentId <= 0) {
      throw new AppError(400, '올바르지 않은 요청 번호입니다.');
    }

    await withTransaction(async (conn) => {
      const checkRes = await conn.execute(
        `SELECT COMMENT_ID, POST_ID, MEMBER_ID, COMMENT_STATUS
         FROM MYR_COMMENTS
         WHERE COMMENT_ID = :commentId AND POST_ID = :postId`,
        { commentId, postId }
      );

      if (checkRes.rows.length === 0 || checkRes.rows[0].COMMENT_STATUS === 'DELETED') {
        throw new AppError(404, '이미 삭제되었거나 존재하지 않는 댓글입니다.');
      }

      const comment = checkRes.rows[0];
      if (comment.MEMBER_ID !== req.user.userId && req.user.role !== 'ADMIN') {
        throw new AppError(403, '댓글을 삭제할 권한이 없습니다.');
      }

      await conn.execute(
        `UPDATE MYR_COMMENTS
         SET COMMENT_STATUS = 'DELETED',
             DELETED_AT = SYSTIMESTAMP,
             UPDATED_AT = SYSTIMESTAMP
         WHERE COMMENT_ID = :commentId`,
        { commentId }
      );

      await conn.execute(
        `UPDATE MYR_POSTS
         SET COMMENT_COUNT = CASE WHEN COMMENT_COUNT > 0 THEN COMMENT_COUNT - 1 ELSE 0 END,
             UPDATED_AT = SYSTIMESTAMP
         WHERE POST_ID = :postId`,
        { postId }
      );
    });

    sendSuccess(res, {
      message: '댓글이 삭제되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 댓글 및 대댓글 수정 (작성자 본인 전용)
 * PATCH /api/posts/:postId/comments/:commentId
 */
export async function updateComment(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    const commentId = Number(req.params.commentId);
    const content = req.body.content?.trim();

    if (!Number.isInteger(postId) || postId <= 0 || !Number.isInteger(commentId) || commentId <= 0) {
      throw new AppError(400, '올바르지 않은 요청 번호입니다.');
    }
    if (!content || content.length > 2000) {
      throw new AppError(400, '댓글 내용은 1~2000자 사이로 입력해 주세요.');
    }

    const result = await executeQuery(
      `UPDATE MYR_COMMENTS
       SET CONTENT = :content,
           UPDATED_AT = SYSTIMESTAMP
       WHERE COMMENT_ID = :commentId
         AND POST_ID = :postId
         AND MEMBER_ID = :memberId
         AND COMMENT_STATUS = 'ACTIVE'`,
      { content, commentId, postId, memberId: req.user.userId },
      { autoCommit: true }
    );

    if (result.rowsAffected === 0) {
      throw new AppError(403, '수정 권한이 없거나 존재하지 않는 댓글입니다.');
    }

    sendSuccess(res, {
      message: '댓글이 수정되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}
