// 좋아요, 댓글, 팔로우, 아카이브 수정 제안 등 이벤트 발생 시 MYR_NOTIFICATIONS에 알림을 안전하게 적재합니다.
// (자기 자신에게 발생하는 알림은 자동 스킵)

import { executeQuery } from '../config/db.js';

/**
 * 통합 알림 생성 헬퍼 (자기 자신에게는 알림 생성 안 함)
 */
export async function createNotification({
  memberId,
  actorId = null,
  notificationType,
  targetType = null,
  targetId = null,
  editRequestId = null,
  notificationContent = null,
}) {
  if (!memberId || (actorId && Number(memberId) === Number(actorId))) {
    return;
  }

  await executeQuery(
    `INSERT INTO MYR_NOTIFICATIONS (
       NOTIFICATION_ID, MEMBER_ID, ACTOR_ID, NOTIFICATION_TYPE,
       TARGET_TYPE, TARGET_ID, EDIT_REQUEST_ID, NOTIFICATION_CONTENT,
       IS_READ, IS_ARCHIVED, CREATED_AT
     ) VALUES (
       MYR_NOTIFICATIONS_SEQ.NEXTVAL, :memberId, :actorId, :notificationType,
       :targetType, :targetId, :editRequestId, :notificationContent,
       'N', 'N', SYSTIMESTAMP
     )`,
    {
      memberId,
      actorId,
      notificationType,
      targetType,
      targetId,
      editRequestId,
      notificationContent,
    },
    { autoCommit: true }
  );
}
