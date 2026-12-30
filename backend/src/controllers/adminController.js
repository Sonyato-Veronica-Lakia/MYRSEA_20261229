// 신고 목록/처리, 회원 제재 목록/부여/해제, 아카이브 평가 숨김 및 경고 기록

import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const SANCTION_DAYS = {
  SUSPEND_3D: 3,
  SUSPEND_7D: 7,
  SUSPEND_30D: 30,
  PERMANENT: null,
};

/**
 * 1. 전체 신고 목록 조회
 * GET /api/admin/reports
 */
export async function getAdminReports(req, res, next) {
  try {
    const status = req.query.status?.toUpperCase();
    const conditions = ['1 = 1'];
    const binds = {};

    if (status) {
      conditions.push(`r.REPORT_STATUS = :status`);
      binds.status = status;
    }

    const result = await executeQuery(
      `SELECT r.REPORT_ID, r.REPORTER_ID, m.LOGIN_ID AS REPORTER_LOGIN_ID, m.USERNAME AS REPORTER_USERNAME,
              r.TARGET_TYPE, r.TARGET_ID, r.REPORT_REASON, r.REPORT_DETAIL,
              r.REPORT_STATUS, r.ADMIN_ID, r.ADMIN_NOTE, r.CREATED_AT, r.PROCESSED_AT
       FROM MYR_REPORTS r
       JOIN MYR_MEMBERS m ON r.REPORTER_ID = m.MEMBER_ID
       WHERE ${conditions.join(' AND ')}
       ORDER BY r.CREATED_AT DESC`,
      binds
    );

    sendSuccess(res, {
      message: '관리자 신고 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 신고 처리 (ACCEPTED / REJECTED + 선택적 대상 숨김 처리)
 * PATCH /api/admin/reports/:reportId
 */
export async function processReport(req, res, next) {
  try {
    const reportId = Number(req.params.reportId);
    const adminId = req.user.userId;
    const decision = req.body.decision?.toUpperCase(); // ACCEPTED | REJECTED
    const adminNote = req.body.adminNote?.trim() || null;
    const hideTarget = Boolean(req.body.hideTarget);

    if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
      throw new AppError(400, '신고 처리 상태는 ACCEPTED 또는 REJECTED여야 합니다.');
    }

    await withTransaction(async (conn) => {
      const repRes = await conn.execute(
        `SELECT * FROM MYR_REPORTS WHERE REPORT_ID = :reportId`,
        { reportId }
      );
      if (repRes.rows.length === 0) {
        throw new AppError(404, '존재하지 않는 신고 내역입니다.');
      }

      const report = repRes.rows[0];
      if (!['PENDING', 'UNDER_REVIEW'].includes(report.REPORT_STATUS)) {
        throw new AppError(400, '이미 처리 완료된 신고입니다.');
      }

      await conn.execute(
        `UPDATE MYR_REPORTS
         SET REPORT_STATUS = :decision,
             ADMIN_ID = :adminId,
             ADMIN_NOTE = :adminNote,
             PROCESSED_AT = SYSTIMESTAMP
         WHERE REPORT_ID = :reportId`,
        { decision, adminId, adminNote, reportId }
      );

      if (decision === 'ACCEPTED' && hideTarget) {
        if (report.TARGET_TYPE === 'POST') {
          await conn.execute(
            `UPDATE MYR_POSTS SET POST_STATUS = 'HIDDEN', UPDATED_AT = SYSTIMESTAMP WHERE POST_ID = :targetId`,
            { targetId: report.TARGET_ID }
          );
        } else if (report.TARGET_TYPE === 'COMMENT') {
          await conn.execute(
            `UPDATE MYR_COMMENTS SET COMMENT_STATUS = 'HIDDEN', UPDATED_AT = SYSTIMESTAMP WHERE COMMENT_ID = :targetId`,
            { targetId: report.TARGET_ID }
          );
        }
      }
    });

    sendSuccess(res, {
      message: `신고가 ${decision === 'ACCEPTED' ? '승인' : '반려'} 처리되었습니다.`,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 회원 제재 목록 조회
 * GET /api/admin/sanctions
 */
export async function getAdminSanctions(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT s.SANCTION_ID, s.MEMBER_ID, m.LOGIN_ID, m.USERNAME, m.MEMBER_STATUS,
              s.ADMIN_ID, a.LOGIN_ID AS ADMIN_LOGIN_ID,
              s.SANCTION_TYPE, s.SANCTION_REASON, s.SANCTION_STATUS,
              s.STARTED_AT, s.ENDS_AT, s.RELEASED_AT, s.RELEASE_REASON
       FROM MYR_SANCTIONS s
       JOIN MYR_MEMBERS m ON s.MEMBER_ID = m.MEMBER_ID
       JOIN MYR_MEMBERS a ON s.ADMIN_ID = a.MEMBER_ID
       ORDER BY s.CREATED_AT DESC`
    );

    sendSuccess(res, {
      message: '회원 제재 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 회원 제재 부여 (회원 상태 SUSPENDED 전환 + 활성 로그인 세션 즉시 무효화)
 * POST /api/admin/sanctions
 */
export async function createSanction(req, res, next) {
  try {
    const adminId = req.user.userId;
    const memberId = Number(req.body.memberId);
    const sanctionType = req.body.sanctionType?.toUpperCase();
    const sanctionReason = req.body.sanctionReason?.trim();

    if (!Number.isInteger(memberId) || memberId <= 0) {
      throw new AppError(400, '올바르지 않은 대상 회원 번호입니다.');
    }
    if (!Object.prototype.hasOwnProperty.call(SANCTION_DAYS, sanctionType)) {
      throw new AppError(400, '제재 유형은 SUSPEND_3D, SUSPEND_7D, SUSPEND_30D, PERMANENT 중 하나여야 합니다.');
    }
    if (!sanctionReason) {
      throw new AppError(400, '제재 사유는 필수 입력 항목입니다.');
    }
    if (memberId === adminId) {
      throw new AppError(400, '자기 자신에게는 제재를 부여할 수 없습니다.');
    }

    const days = SANCTION_DAYS[sanctionType];

    const sanctionId = await withTransaction(async (conn) => {
      const memberRes = await conn.execute(
        `SELECT MEMBER_ID, MEMBER_ROLE, MEMBER_STATUS FROM MYR_MEMBERS WHERE MEMBER_ID = :memberId`,
        { memberId }
      );
      if (memberRes.rows.length === 0 || memberRes.rows[0].MEMBER_STATUS === 'WITHDRAWN') {
        throw new AppError(404, '존재하지 않거나 탈퇴한 회원입니다.');
      }
      if (memberRes.rows[0].MEMBER_ROLE === 'ADMIN') {
        throw new AppError(403, '관리자 계정은 제재할 수 없습니다.');
      }

      const activeCheck = await conn.execute(
        `SELECT SANCTION_ID FROM MYR_SANCTIONS WHERE MEMBER_ID = :memberId AND SANCTION_STATUS = 'ACTIVE'`,
        { memberId }
      );
      if (activeCheck.rows.length > 0) {
        throw new AppError(409, '해당 회원은 이미 활성 상태의 제재가 적용 중입니다.', 'ACTIVE_SANCTION_EXISTS');
      }

      const insertRes = await conn.execute(
        `INSERT INTO MYR_SANCTIONS (
           SANCTION_ID, MEMBER_ID, ADMIN_ID, SANCTION_TYPE, SANCTION_REASON,
           SANCTION_STATUS, STARTED_AT, ENDS_AT, CREATED_AT
         ) VALUES (
           MYR_SANCTIONS_SEQ.NEXTVAL, :memberId, :adminId, :sanctionType, :sanctionReason,
           'ACTIVE', SYSTIMESTAMP,
           CASE WHEN :days IS NULL THEN NULL ELSE SYSTIMESTAMP + NUMTODSINTERVAL(:days, 'DAY') END,
           SYSTIMESTAMP
         )
         RETURNING SANCTION_ID INTO :newSanctionId`,
        {
          memberId,
          adminId,
          sanctionType,
          sanctionReason,
          days,
          newSanctionId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      // 회원 상태 정지 처리
      await conn.execute(
        `UPDATE MYR_MEMBERS SET MEMBER_STATUS = 'SUSPENDED', UPDATED_AT = SYSTIMESTAMP WHERE MEMBER_ID = :memberId`,
        { memberId }
      );

      // 기존 로그인 세션 즉시 무효화
      await conn.execute(
        `UPDATE MYR_LOGIN_SESSIONS SET REVOKED_AT = SYSTIMESTAMP WHERE MEMBER_ID = :memberId AND REVOKED_AT IS NULL`,
        { memberId }
      );

      return insertRes.outBinds.newSanctionId[0];
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '회원 제재가 적용되었으며 기존 세션이 무효화되었습니다.',
      data: { sanctionId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 회원 제재 해제
 * PATCH /api/admin/sanctions/:sanctionId/release
 */
export async function releaseSanction(req, res, next) {
  try {
    const sanctionId = Number(req.params.sanctionId);
    const adminId = req.user.userId;
    const releaseReason = req.body.releaseReason?.trim() || '관리자 제재 해제';

    await withTransaction(async (conn) => {
      const sRes = await conn.execute(
        `SELECT MEMBER_ID, SANCTION_STATUS FROM MYR_SANCTIONS WHERE SANCTION_ID = :sanctionId`,
        { sanctionId }
      );
      if (sRes.rows.length === 0) {
        throw new AppError(404, '존재하지 않는 제재 내역입니다.');
      }
      if (sRes.rows[0].SANCTION_STATUS !== 'ACTIVE') {
        throw new AppError(400, '현재 활성 상태인 제재만 해제할 수 있습니다.');
      }

      const targetMemberId = sRes.rows[0].MEMBER_ID;

      await conn.execute(
        `UPDATE MYR_SANCTIONS
         SET SANCTION_STATUS = 'RELEASED',
             RELEASED_AT = SYSTIMESTAMP,
             RELEASED_BY = :adminId,
             RELEASE_REASON = :releaseReason
         WHERE SANCTION_ID = :sanctionId`,
        { adminId, releaseReason, sanctionId }
      );

      await conn.execute(
        `UPDATE MYR_MEMBERS
         SET MEMBER_STATUS = 'ACTIVE', UPDATED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :targetMemberId AND MEMBER_STATUS = 'SUSPENDED'`,
        { targetMemberId }
      );
    });

    sendSuccess(res, {
      message: '회원 제재가 해제되고 계정이 활성화되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 6. 부적절한 아카이브 작품 평가 숨김 처리
 * PATCH /api/admin/archive/reviews/:reviewId/hide
 */
export async function hideArchiveReview(req, res, next) {
  try {
    const reviewId = Number(req.params.reviewId);
    const adminId = req.user.userId;
    const adminNote = req.body.adminNote?.trim();

    if (!adminNote) {
      throw new AppError(400, '평가 숨김 처리 시 관리자 사유(adminNote)는 필수입니다.');
    }

    const result = await executeQuery(
      `UPDATE MYR_ARCHIVE_REVIEWS
       SET REVIEW_STATUS = 'HIDDEN',
           ADMIN_ID = :adminId,
           ADMIN_NOTE = :adminNote,
           HIDDEN_AT = SYSTIMESTAMP,
           UPDATED_AT = SYSTIMESTAMP
       WHERE REVIEW_ID = :reviewId AND REVIEW_STATUS = 'ACTIVE'`,
      { adminId, adminNote, reviewId },
      { autoCommit: true }
    );

    if (result.rowsAffected === 0) {
      throw new AppError(404, '존재하지 않거나 이미 숨김 처리된 평가입니다.');
    }

    sendSuccess(res, {
      message: '부적절한 평가가 숨김 처리되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}
