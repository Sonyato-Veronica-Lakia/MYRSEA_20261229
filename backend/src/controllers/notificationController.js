//내 알림 목록 조회(발신자 닉네임 JOIN 포함), 미읽음 알림 개수 조회, 단건 읽음 및 전체 읽음 처리를 수행합니다.


import { executeQuery } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

/**
 * 1. 내 통합 알림 목록 조회
 * GET /api/notifications
 */
export async function getMyNotifications(req, res, next) {
  try {
    const memberId = req.user.userId;

    const result = await executeQuery(
      `SELECT
         n.NOTIFICATION_ID, n.MEMBER_ID, n.ACTOR_ID,
         a.LOGIN_ID AS ACTOR_LOGIN_ID, a.USERNAME AS ACTOR_USERNAME,
         n.NOTIFICATION_TYPE, n.TARGET_TYPE, n.TARGET_ID, n.EDIT_REQUEST_ID,
         n.NOTIFICATION_CONTENT, n.IS_READ, n.IS_ARCHIVED,
         n.READ_AT, n.CREATED_AT
       FROM MYR_NOTIFICATIONS n
       LEFT JOIN MYR_MEMBERS a ON n.ACTOR_ID = a.MEMBER_ID
       WHERE n.MEMBER_ID = :memberId
         AND n.DELETED_AT IS NULL
       ORDER BY n.CREATED_AT DESC`,
      { memberId }
    );

    sendSuccess(res, {
      message: '알림 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 미읽음 알림 개수 조회
 * GET /api/notifications/unread-count
 */
export async function getUnreadNotificationCount(req, res, next) {
  try {
    const memberId = req.user.userId;

    const result = await executeQuery(
      `SELECT COUNT(*) AS UNREAD_COUNT
       FROM MYR_NOTIFICATIONS
       WHERE MEMBER_ID = :memberId
         AND IS_READ = 'N'
         AND DELETED_AT IS NULL`,
      { memberId }
    );

    sendSuccess(res, {
      message: '미읽음 알림 개수 조회 성공',
      data: { unreadCount: result.rows[0].UNREAD_COUNT },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 단건 알림 읽음 처리
 * PATCH /api/notifications/:notificationId/read
 */
export async function markNotificationRead(req, res, next) {
  try {
    const notificationId = Number(req.params.notificationId);
    const memberId = req.user.userId;

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      throw new AppError(400, '올바르지 않은 알림 번호입니다.');
    }

    const result = await executeQuery(
      `UPDATE MYR_NOTIFICATIONS
       SET IS_READ = 'Y',
           READ_AT = COALESCE(READ_AT, SYSTIMESTAMP)
       WHERE NOTIFICATION_ID = :notificationId
         AND MEMBER_ID = :memberId
         AND DELETED_AT IS NULL`,
      { notificationId, memberId },
      { autoCommit: true }
    );

    if (result.rowsAffected === 0) {
      throw new AppError(404, '존재하지 않는 알림입니다.');
    }

    sendSuccess(res, {
      message: '알림을 읽음 처리했습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 전체 알림 읽음 처리
 * PATCH /api/notifications/read-all
 */
export async function markAllNotificationsRead(req, res, next) {
  try {
    const memberId = req.user.userId;

    await executeQuery(
      `UPDATE MYR_NOTIFICATIONS
       SET IS_READ = 'Y',
           READ_AT = COALESCE(READ_AT, SYSTIMESTAMP)
       WHERE MEMBER_ID = :memberId
         AND IS_READ = 'N'
         AND DELETED_AT IS NULL`,
      { memberId },
      { autoCommit: true }
    );

    sendSuccess(res, {
      message: '모든 알림을 읽음 처리했습니다.',
    });
  } catch (err) {
    next(err);
  }
}
