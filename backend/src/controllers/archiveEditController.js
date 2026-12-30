//아카이브 정보 수정 제안 2단계 검토 및 이력 보존


import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { createNotification } from '../utils/notificationHelper.js';

const VALID_TARGETS = new Set(['WORK', 'PERSON', 'SERIES']);

/**
 * 1. 정보 수정 제안 등록
 * POST /api/archive/edit-requests
 */
export async function createEditRequest(req, res, next) {
  try {
    const requesterId = req.user.userId;
    const targetType = req.body.targetType?.toUpperCase();
    const targetId = Number(req.body.targetId);
    const requestReason = req.body.requestReason?.trim();
    const proposedDataObj = req.body.proposedData;

    if (!VALID_TARGETS.has(targetType)) {
      throw new AppError(400, '수정 대상 유형은 WORK, PERSON, SERIES 중 하나여야 합니다.');
    }
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new AppError(400, '올바르지 않은 대상 번호입니다.');
    }
    if (!requestReason) {
      throw new AppError(400, '수정 제안 사유는 필수 입력 항목입니다.');
    }
    if (!proposedDataObj || typeof proposedDataObj !== 'object') {
      throw new AppError(400, '제안할 수정 데이터(proposedData)가 필요합니다.');
    }

    const resultData = await withTransaction(async (conn) => {
      let targetSql = '';
      if (targetType === 'WORK') {
        targetSql = `SELECT WORK_TITLE, WORK_TITLE_ORIGINAL, WORK_TITLE_EN, WORK_DESCRIPTION, COUNTRY, CREATED_BY
                     FROM MYR_ARCHIVE_WORKS WHERE WORK_ID = :targetId AND WORK_STATUS = 'ACTIVE'`;
      } else if (targetType === 'PERSON') {
        targetSql = `SELECT PERSON_NAME, PERSON_NAME_ORIGINAL, PERSON_NAME_EN, PERSON_DESCRIPTION, NATIONALITY, CREATED_BY
                     FROM MYR_ARCHIVE_PERSONS WHERE PERSON_ID = :targetId AND PERSON_STATUS = 'ACTIVE'`;
      } else {
        targetSql = `SELECT SERIES_NAME, SERIES_DESCRIPTION, CREATED_BY
                     FROM MYR_ARCHIVE_SERIES WHERE SERIES_ID = :targetId AND SERIES_STATUS = 'ACTIVE'`;
      }

      const targetRes = await conn.execute(targetSql, { targetId });
      if (targetRes.rows.length === 0) {
        throw new AppError(404, '수정 제안 대상이 존재하지 않거나 비활성 상태입니다.');
      }

      const currentRow = targetRes.rows[0];
      const originalCreatorId = currentRow.CREATED_BY;
      const beforeDataJson = JSON.stringify(toJson(currentRow));
      const proposedDataJson = JSON.stringify(proposedDataObj);

      // 본인 등록 정보에 본인이 수정 제안하면 1차 검토 생략 (SKIPPED)
      const isSelfProposal = requesterId === originalCreatorId;
      const initialStatus = isSelfProposal ? 'AUTHOR_APPROVED' : 'PENDING_AUTHOR';
      const reviewMethod = isSelfProposal ? 'SKIPPED' : null;

      const insertRes = await conn.execute(
        `INSERT INTO MYR_ARCHIVE_EDIT_REQUESTS (
           EDIT_REQUEST_ID, TARGET_TYPE, TARGET_ID, REQUESTER_ID, ORIGINAL_CREATOR_ID,
           REQUEST_REASON, BEFORE_DATA, PROPOSED_DATA, REQUEST_STATUS,
           AUTHOR_REVIEWER_ID, AUTHOR_REVIEW_METHOD, AUTHOR_REVIEWED_AT,
           CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_ARCHIVE_EDIT_REQUESTS_SEQ.NEXTVAL, :targetType, :targetId, :requesterId, :originalCreatorId,
           :requestReason, :beforeData, :proposedData, :requestStatus,
           :authorReviewerId, :authorReviewMethod,
           CASE WHEN :isSelf = 'Y' THEN SYSTIMESTAMP ELSE NULL END,
           SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING EDIT_REQUEST_ID INTO :editRequestId`,
        {
          targetType,
          targetId,
          requesterId,
          originalCreatorId,
          requestReason,
          beforeData: beforeDataJson,
          proposedData: proposedDataJson,
          requestStatus: initialStatus,
          authorReviewerId: isSelfProposal ? requesterId : null,
          authorReviewMethod: reviewMethod,
          isSelf: isSelfProposal ? 'Y' : 'N',
          editRequestId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      return {
        editRequestId: insertRes.outBinds.editRequestId[0],
        originalCreatorId,
        isSelfProposal,
        initialStatus,
      };
    });

    // 타인이 제안한 경우 최초 작성자에게 통합 알림 발송
    if (!resultData.isSelfProposal) {
      await createNotification({
        memberId: resultData.originalCreatorId,
        actorId: requesterId,
        notificationType: 'ARCHIVE_EDIT_REQUESTED',
        targetType,
        targetId,
        editRequestId: resultData.editRequestId,
        notificationContent: `등록하신 아카이브(${targetType} #${targetId})에 새로운 정보 수정 제안이 도착했습니다.`,
      });
    }

    sendSuccess(res, {
      statusCode: 201,
      message: resultData.isSelfProposal
        ? '본인 등록 정보이므로 1차 검토가 생략되고 관리자 최종 검토 대기 상태로 등록되었습니다.'
        : '정보 수정 제안이 등록되었습니다. (최초 작성자 1차 검토 대기)',
      data: {
        editRequestId: resultData.editRequestId,
        requestStatus: resultData.initialStatus,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 수정 제안 목록 조회
 * GET /api/archive/edit-requests
 */
export async function getEditRequests(req, res, next) {
  try {
    const status = req.query.status?.toUpperCase();
    const conditions = ['1 = 1'];
    const binds = {};

    if (status) {
      conditions.push(`er.REQUEST_STATUS = :status`);
      binds.status = status;
    }

    const result = await executeQuery(
      `SELECT er.EDIT_REQUEST_ID, er.TARGET_TYPE, er.TARGET_ID,
              er.REQUESTER_ID, req_m.LOGIN_ID AS REQUESTER_LOGIN_ID, req_m.USERNAME AS REQUESTER_USERNAME,
              er.ORIGINAL_CREATOR_ID, orig_m.LOGIN_ID AS CREATOR_LOGIN_ID, orig_m.USERNAME AS CREATOR_USERNAME,
              er.REQUEST_REASON, er.BEFORE_DATA, er.PROPOSED_DATA,
              er.REQUEST_STATUS, er.AUTHOR_REVIEW_METHOD, er.AUTHOR_NOTE, er.ADMIN_NOTE,
              er.CREATED_AT, er.UPDATED_AT
       FROM MYR_ARCHIVE_EDIT_REQUESTS er
       JOIN MYR_MEMBERS req_m ON er.REQUESTER_ID = req_m.MEMBER_ID
       JOIN MYR_MEMBERS orig_m ON er.ORIGINAL_CREATOR_ID = orig_m.MEMBER_ID
       WHERE ${conditions.join(' AND ')}
       ORDER BY er.CREATED_AT DESC`,
      binds
    );

    sendSuccess(res, {
      message: '정보 수정 제안 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 최초 작성자 1차 검토 (또는 탈퇴/장기미접속 시 관리자 대체 검토 DELEGATED)
 * PATCH /api/archive/edit-requests/:editRequestId/author-review
 */
export async function reviewByAuthor(req, res, next) {
  try {
    const editRequestId = Number(req.params.editRequestId);
    const reviewerId = req.user.userId;
    const isAdmin = req.user.role === 'ADMIN';
    const decision = req.body.decision?.toUpperCase(); // APPROVE | REJECT
    const authorNote = req.body.authorNote?.trim() || null;

    if (!['APPROVE', 'REJECT'].includes(decision)) {
      throw new AppError(400, '검토 결과는 APPROVE 또는 REJECT여야 합니다.');
    }
    if (decision === 'REJECT' && !authorNote) {
      throw new AppError(400, '수정 제안 거부 시 사유(authorNote)는 필수입니다.');
    }

    const info = await withTransaction(async (conn) => {
      const reqRes = await conn.execute(
        `SELECT er.*, m.MEMBER_STATUS AS CREATOR_STATUS, m.LAST_LOGIN_AT AS CREATOR_LAST_LOGIN
         FROM MYR_ARCHIVE_EDIT_REQUESTS er
         JOIN MYR_MEMBERS m ON er.ORIGINAL_CREATOR_ID = m.MEMBER_ID
         WHERE er.EDIT_REQUEST_ID = :editRequestId`,
        { editRequestId }
      );

      if (reqRes.rows.length === 0) {
        throw new AppError(404, '존재하지 않는 수정 제안입니다.');
      }

      const item = reqRes.rows[0];
      if (item.REQUEST_STATUS !== 'PENDING_AUTHOR') {
        throw new AppError(400, `현재 상태(${item.REQUEST_STATUS})에서는 1차 검토를 진행할 수 없습니다.`);
      }

      const isOriginalAuthor = item.ORIGINAL_CREATOR_ID === reviewerId;
      if (!isOriginalAuthor && !isAdmin) {
        throw new AppError(403, '최초 작성자만 1차 검토를 수행할 수 있습니다.');
      }

      const reviewMethod = isOriginalAuthor ? 'ORIGINAL' : 'DELEGATED';
      const nextStatus = decision === 'APPROVE' ? 'AUTHOR_APPROVED' : 'AUTHOR_REJECTED';

      await conn.execute(
        `UPDATE MYR_ARCHIVE_EDIT_REQUESTS
         SET REQUEST_STATUS = :nextStatus,
             AUTHOR_REVIEWER_ID = :reviewerId,
             AUTHOR_REVIEW_METHOD = :reviewMethod,
             AUTHOR_REVIEWED_AT = SYSTIMESTAMP,
             AUTHOR_NOTE = :authorNote,
             UPDATED_AT = SYSTIMESTAMP
         WHERE EDIT_REQUEST_ID = :editRequestId`,
        {
          nextStatus,
          reviewerId,
          reviewMethod,
          authorNote,
          editRequestId,
        }
      );

      return { requesterId: item.REQUESTER_ID, targetType: item.TARGET_TYPE, targetId: item.TARGET_ID, nextStatus };
    });

    await createNotification({
      memberId: info.requesterId,
      actorId: reviewerId,
      notificationType: info.nextStatus === 'AUTHOR_APPROVED' ? 'ARCHIVE_EDIT_AUTHOR_APPROVED' : 'ARCHIVE_EDIT_AUTHOR_REJECTED',
      targetType: info.targetType,
      targetId: info.targetId,
      editRequestId,
      notificationContent: info.nextStatus === 'AUTHOR_APPROVED'
        ? '제안하신 아카이브 정보 수정이 1차 승인되어 관리자 최종 검토로 넘어갔습니다.'
        : `제안하신 아카이브 정보 수정이 1차 검토에서 반려되었습니다. (사유: ${authorNote})`,
    });

    sendSuccess(res, {
      message: info.nextStatus === 'AUTHOR_APPROVED' ? '1차 승인이 완료되었습니다.' : '수정 제안이 반려되었습니다.',
      data: { editRequestId, requestStatus: info.nextStatus },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 관리자 최종 검토 및 원본 반영 + 변경 이력 보존
 * PATCH /api/archive/edit-requests/:editRequestId/admin-review
 */
export async function reviewByAdmin(req, res, next) {
  try {
    const editRequestId = Number(req.params.editRequestId);
    const adminId = req.user.userId;
    const decision = req.body.decision?.toUpperCase();
    const adminNote = req.body.adminNote?.trim() || null;

    if (!['APPROVE', 'REJECT'].includes(decision)) {
      throw new AppError(400, '최종 검토 결과는 APPROVE 또는 REJECT여야 합니다.');
    }
    if (decision === 'REJECT' && !adminNote) {
      throw new AppError(400, '최종 거부 시 사유(adminNote)는 필수입니다.');
    }

    const info = await withTransaction(async (conn) => {
      const reqRes = await conn.execute(
        `SELECT * FROM MYR_ARCHIVE_EDIT_REQUESTS WHERE EDIT_REQUEST_ID = :editRequestId`,
        { editRequestId }
      );

      if (reqRes.rows.length === 0) {
        throw new AppError(404, '존재하지 않는 수정 제안입니다.');
      }

      const item = reqRes.rows[0];
      if (item.REQUEST_STATUS !== 'AUTHOR_APPROVED') {
        throw new AppError(400, `1차 승인(AUTHOR_APPROVED) 상태의 제안만 최종 검토할 수 있습니다. (현재: ${item.REQUEST_STATUS})`);
      }

      const nextStatus = decision === 'APPROVE' ? 'ADMIN_APPROVED' : 'ADMIN_REJECTED';

      if (decision === 'APPROVE') {
        const proposed = JSON.parse(item.PROPOSED_DATA);

        if (item.TARGET_TYPE === 'WORK') {
          await conn.execute(
            `UPDATE MYR_ARCHIVE_WORKS
             SET WORK_TITLE = COALESCE(:workTitle, WORK_TITLE),
                 WORK_TITLE_ORIGINAL = COALESCE(:workTitleOriginal, WORK_TITLE_ORIGINAL),
                 WORK_TITLE_EN = COALESCE(:workTitleEn, WORK_TITLE_EN),
                 WORK_DESCRIPTION = COALESCE(:workDescription, WORK_DESCRIPTION),
                 COUNTRY = COALESCE(:country, COUNTRY),
                 UPDATED_AT = SYSTIMESTAMP
             WHERE WORK_ID = :targetId`,
            {
              workTitle: proposed.workTitle || null,
              workTitleOriginal: proposed.workTitleOriginal || null,
              workTitleEn: proposed.workTitleEn || null,
              workDescription: proposed.workDescription || null,
              country: proposed.country || null,
              targetId: item.TARGET_ID,
            }
          );
        } else if (item.TARGET_TYPE === 'PERSON') {
          await conn.execute(
            `UPDATE MYR_ARCHIVE_PERSONS
             SET PERSON_NAME = COALESCE(:personName, PERSON_NAME),
                 PERSON_NAME_ORIGINAL = COALESCE(:personNameOriginal, PERSON_NAME_ORIGINAL),
                 PERSON_NAME_EN = COALESCE(:personNameEn, PERSON_NAME_EN),
                 PERSON_DESCRIPTION = COALESCE(:personDescription, PERSON_DESCRIPTION),
                 NATIONALITY = COALESCE(:nationality, NATIONALITY),
                 UPDATED_AT = SYSTIMESTAMP
             WHERE PERSON_ID = :targetId`,
            {
              personName: proposed.personName || null,
              personNameOriginal: proposed.personNameOriginal || null,
              personNameEn: proposed.personNameEn || null,
              personDescription: proposed.personDescription || null,
              nationality: proposed.nationality || null,
              targetId: item.TARGET_ID,
            }
          );
        } else if (item.TARGET_TYPE === 'SERIES') {
          await conn.execute(
            `UPDATE MYR_ARCHIVE_SERIES
             SET SERIES_NAME = COALESCE(:seriesName, SERIES_NAME),
                 SERIES_DESCRIPTION = COALESCE(:seriesDescription, SERIES_DESCRIPTION),
                 UPDATED_AT = SYSTIMESTAMP
             WHERE SERIES_ID = :targetId`,
            {
              seriesName: proposed.seriesName || null,
              seriesDescription: proposed.seriesDescription || null,
              targetId: item.TARGET_ID,
            }
          );
        }

        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_EDIT_HISTORY (
             HISTORY_ID, TARGET_TYPE, TARGET_ID, EDIT_REQUEST_ID,
             CHANGED_BY, CHANGE_TYPE, BEFORE_DATA, AFTER_DATA, CHANGE_REASON, CHANGED_AT
           ) VALUES (
             MYR_ARCHIVE_EDIT_HISTORY_SEQ.NEXTVAL, :targetType, :targetId, :editRequestId,
             :changedBy, 'UPDATE', :beforeData, :afterData, :changeReason, SYSTIMESTAMP
           )`,
          {
            targetType: item.TARGET_TYPE,
            targetId: item.TARGET_ID,
            editRequestId,
            changedBy: item.REQUESTER_ID,
            beforeData: item.BEFORE_DATA,
            afterData: item.PROPOSED_DATA,
            changeReason: item.REQUEST_REASON,
          }
        );
      }

      await conn.execute(
        `UPDATE MYR_ARCHIVE_EDIT_REQUESTS
         SET REQUEST_STATUS = :nextStatus,
             ADMIN_ID = :adminId,
             ADMIN_REVIEWED_AT = SYSTIMESTAMP,
             ADMIN_NOTE = :adminNote,
             UPDATED_AT = SYSTIMESTAMP
         WHERE EDIT_REQUEST_ID = :editRequestId`,
        {
          nextStatus,
          adminId,
          adminNote,
          editRequestId,
        }
      );

      return { requesterId: item.REQUESTER_ID, targetType: item.TARGET_TYPE, targetId: item.TARGET_ID, nextStatus };
    });

    await createNotification({
      memberId: info.requesterId,
      actorId: adminId,
      notificationType: info.nextStatus === 'ADMIN_APPROVED' ? 'ARCHIVE_EDIT_ADMIN_APPROVED' : 'ARCHIVE_EDIT_ADMIN_REJECTED',
      targetType: info.targetType,
      targetId: info.targetId,
      editRequestId,
      notificationContent: info.nextStatus === 'ADMIN_APPROVED'
        ? '제안하신 아카이브 정보 수정이 최종 승인되어 반영되었습니다.'
        : `제안하신 아카이브 정보 수정이 관리자 최종 검토에서 반려되었습니다. (사유: ${adminNote})`,
    });

    sendSuccess(res, {
      message: info.nextStatus === 'ADMIN_APPROVED' ? '최종 승인 및 원본 반영이 완료되었습니다.' : '수정 제안이 최종 반려되었습니다.',
      data: { editRequestId, requestStatus: info.nextStatus },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 대상별(WORK / PERSON / SERIES) 변경 이력 타임라인 조회
 * GET /api/archive/history/:targetType/:targetId
 */
export async function getEditHistory(req, res, next) {
  try {
    const targetType = req.params.targetType?.toUpperCase();
    const targetId = Number(req.params.targetId);

    if (!VALID_TARGETS.has(targetType) || !Number.isInteger(targetId) || targetId <= 0) {
      throw new AppError(400, '올바르지 않은 이력 조회 대상입니다.');
    }

    const result = await executeQuery(
      `SELECT h.HISTORY_ID, h.TARGET_TYPE, h.TARGET_ID, h.EDIT_REQUEST_ID,
              h.CHANGED_BY, m.LOGIN_ID AS CHANGER_LOGIN_ID, m.USERNAME AS CHANGER_USERNAME,
              h.CHANGE_TYPE, h.BEFORE_DATA, h.AFTER_DATA, h.CHANGE_REASON, h.CHANGED_AT
       FROM MYR_ARCHIVE_EDIT_HISTORY h
       JOIN MYR_MEMBERS m ON h.CHANGED_BY = m.MEMBER_ID
       WHERE h.TARGET_TYPE = :targetType AND h.TARGET_ID = :targetId
       ORDER BY h.CHANGED_AT DESC`,
      { targetType, targetId }
    );

    sendSuccess(res, {
      message: '변경 이력 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}
