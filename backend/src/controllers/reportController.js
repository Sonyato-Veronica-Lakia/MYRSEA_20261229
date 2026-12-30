//게시물(POST), 댓글(COMMENT), 회원(MEMBER) 대상 존재 및 자기 자신 신고 여부를 
//서버에서 검증한 뒤 MYR_REPORTS에 접수합니다.

import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const VALID_TARGET_TYPES = new Set(['POST', 'COMMENT', 'MEMBER']);
const VALID_REASONS = new Set(['SPAM', 'ABUSE', 'HATE', 'INAPPROPRIATE', 'IMPERSONATION', 'OTHER']);

/**
 * 1. 신고 접수
 * POST /api/reports
 */
export async function createReport(req, res, next) {
  try {
    const reporterId = req.user.userId;
    const targetType = req.body.targetType?.toUpperCase();
    const targetId = Number(req.body.targetId);
    const reportReason = req.body.reportReason?.toUpperCase();
    const reportDetail = req.body.reportDetail?.trim() || null;

    if (!VALID_TARGET_TYPES.has(targetType)) {
      throw new AppError(400, '신고 대상 유형은 POST, COMMENT, MEMBER 중 하나여야 합니다.');
    }
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new AppError(400, '올바르지 않은 신고 대상 번호입니다.');
    }
    if (!VALID_REASONS.has(reportReason)) {
      throw new AppError(400, '올바르지 않은 신고 사유입니다.');
    }
    if (reportDetail && reportDetail.length > 1000) {
      throw new AppError(400, '신고 상세 내용은 최대 1000자까지 입력할 수 있습니다.');
    }

    const reportId = await withTransaction(async (conn) => {
      // 1) 다형성 대상 존재 여부 및 자기 자신 신고 검증
      if (targetType === 'POST') {
        const postRes = await conn.execute(
          `SELECT MEMBER_ID, POST_STATUS FROM MYR_POSTS WHERE POST_ID = :targetId`,
          { targetId }
        );
        if (postRes.rows.length === 0 || postRes.rows[0].POST_STATUS === 'DELETED') {
          throw new AppError(404, '존재하지 않거나 삭제된 게시물입니다.');
        }
        if (postRes.rows[0].MEMBER_ID === reporterId) {
          throw new AppError(400, '본인이 작성한 게시물은 신고할 수 없습니다.');
        }
      } else if (targetType === 'COMMENT') {
        const commentRes = await conn.execute(
          `SELECT MEMBER_ID, COMMENT_STATUS FROM MYR_COMMENTS WHERE COMMENT_ID = :targetId`,
          { targetId }
        );
        if (commentRes.rows.length === 0 || commentRes.rows[0].COMMENT_STATUS === 'DELETED') {
          throw new AppError(404, '존재하지 않거나 삭제된 댓글입니다.');
        }
        if (commentRes.rows[0].MEMBER_ID === reporterId) {
          throw new AppError(400, '본인이 작성한 댓글은 신고할 수 없습니다.');
        }
      } else if (targetType === 'MEMBER') {
        if (targetId === reporterId) {
          throw new AppError(400, '자기 자신은 신고할 수 없습니다.');
        }
        const memberRes = await conn.execute(
          `SELECT MEMBER_STATUS FROM MYR_MEMBERS WHERE MEMBER_ID = :targetId`,
          { targetId }
        );
        if (memberRes.rows.length === 0 || memberRes.rows[0].MEMBER_STATUS === 'WITHDRAWN') {
          throw new AppError(404, '존재하지 않거나 탈퇴한 회원입니다.');
        }
      }

      // 2) 처리 중인 동일 대상 중복 신고 사전 확인
      const dupRes = await conn.execute(
        `SELECT REPORT_ID FROM MYR_REPORTS
         WHERE REPORTER_ID = :reporterId
           AND TARGET_TYPE = :targetType
           AND TARGET_ID = :targetId
           AND REPORT_STATUS IN ('PENDING', 'UNDER_REVIEW')`,
        { reporterId, targetType, targetId }
      );
      if (dupRes.rows.length > 0) {
        throw new AppError(409, '이미 처리 중인 동일한 신고 내역이 존재합니다.', 'DUPLICATE_ACTIVE_REPORT');
      }

      // 3) 신고 INSERT (MYR_REPORTS_SEQ 사용)
      const insertRes = await conn.execute(
        `INSERT INTO MYR_REPORTS (
           REPORT_ID, REPORTER_ID, TARGET_TYPE, TARGET_ID,
           REPORT_REASON, REPORT_DETAIL, REPORT_STATUS, CREATED_AT
         ) VALUES (
           MYR_REPORTS_SEQ.NEXTVAL, :reporterId, :targetType, :targetId,
           :reportReason, :reportDetail, 'PENDING', SYSTIMESTAMP
         )
         RETURNING REPORT_ID INTO :newReportId`,
        {
          reporterId,
          targetType,
          targetId,
          reportReason,
          reportDetail,
          newReportId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      return insertRes.outBinds.newReportId[0];
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '신고가 정상적으로 접수되었습니다.',
      data: { reportId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 내가 접수한 신고 내역 조회
 * GET /api/reports/me
 */
export async function getMyReports(req, res, next) {
  try {
    const reporterId = req.user.userId;

    const result = await executeQuery(
      `SELECT REPORT_ID, TARGET_TYPE, TARGET_ID, REPORT_REASON, REPORT_DETAIL,
              REPORT_STATUS, CREATED_AT, PROCESSED_AT
       FROM MYR_REPORTS
       WHERE REPORTER_ID = :reporterId
       ORDER BY CREATED_AT DESC`,
      { reporterId }
    );

    sendSuccess(res, {
      message: '내 신고 내역 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}
