//통합 알림 목록(미읽음 개수, 단건/전체 읽음 처리) 확인과 함께, 
//아래쪽에서 바로 POST / COMMENT / MEMBER 대상 신고 접수 및 내 신고 내역 조회를 테스트할 수 있습니다.


import { useEffect, useState } from 'react';
import {
  fetchNotifications,
  fetchUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  submitReport,
  fetchMyReports,
} from '../../api/notificationApi.js';

function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [myReports, setMyReports] = useState([]);

  // 신고 테스트 폼 상태
  const [targetType, setTargetType] = useState('POST');
  const [targetId, setTargetId] = useState('');
  const [reportReason, setReportReason] = useState('SPAM');
  const [reportDetail, setReportDetail] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadAll = async () => {
    setErrorMessage('');
    try {
      const [notifRes, countRes, reportsRes] = await Promise.all([
        fetchNotifications(),
        fetchUnreadCount(),
        fetchMyReports(),
      ]);
      setNotifications(notifRes.data.data || []);
      setUnreadCount(countRes.data.data?.unreadCount ?? 0);
      setMyReports(reportsRes.data.data || []);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '데이터 조회 실패 (로그인 상태를 확인하세요)');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleReadOne = async (notificationId) => {
    try {
      await markNotificationRead(notificationId);
      await loadAll();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '읽음 처리 실패');
    }
  };

  const handleReadAll = async () => {
    try {
      const res = await markAllNotificationsRead();
      setStatusMessage(res.data.message);
      await loadAll();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '전체 읽음 처리 실패');
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await submitReport({
        targetType,
        targetId: Number(targetId),
        reportReason,
        reportDetail,
      });
      setStatusMessage(`${res.data.message} (신고번호: ${res.data.data.reportId})`);
      setTargetId('');
      setReportDetail('');
      await loadAll();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '신고 접수 실패');
    }
  };

  return (
    <div>
      <h2>[MYRSEA] NOTIFICATIONS - 통합 알림 및 신고 테스트 (최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <div>
        <h3>통합 알림함 (미읽음: {unreadCount}개)</h3>
        <button type="button" onClick={handleReadAll} disabled={unreadCount === 0}>
          모두 읽음 처리
        </button>

        {notifications.length === 0 ? (
          <p>도착한 알림이 없습니다.</p>
        ) : (
          <ul>
            {notifications.map((n) => (
              <li key={n.NOTIFICATION_ID}>
                <div>
                  <strong>[{n.NOTIFICATION_TYPE}]</strong>{' '}
                  {n.NOTIFICATION_CONTENT || '(알림 내용 없음)'}{' '}
                  ({n.IS_READ === 'Y' ? '읽음' : '미읽음'})
                </div>
                {n.IS_READ === 'N' && (
                  <button type="button" onClick={() => handleReadOne(n.NOTIFICATION_ID)}>
                    읽음 처리
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <hr />

      <div>
        <h3>신고 접수 테스트 (POST / COMMENT / MEMBER)</h3>
        <form onSubmit={handleSubmitReport}>
          <div>
            <label>신고 대상 유형: </label>
            <select value={targetType} onChange={(e) => setTargetType(e.target.value)}>
              <option value="POST">POST (게시물)</option>
              <option value="COMMENT">COMMENT (댓글)</option>
              <option value="MEMBER">MEMBER (회원)</option>
            </select>
          </div>
          <div>
            <label>대상 ID (숫자): </label>
            <input
              type="number"
              min="1"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              required
            />
          </div>
          <div>
            <label>신고 사유: </label>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              <option value="SPAM">SPAM (스팸/광고)</option>
              <option value="ABUSE">ABUSE (욕설/비방)</option>
              <option value="HATE">HATE (혐오 표현)</option>
              <option value="INAPPROPRIATE">INAPPROPRIATE (부적절한 콘텐츠)</option>
              <option value="IMPERSONATION">IMPERSONATION (사칭)</option>
              <option value="OTHER">OTHER (기타)</option>
            </select>
          </div>
          <div>
            <label>상세 내용 (선택): </label>
            <input
              type="text"
              size="40"
              value={reportDetail}
              onChange={(e) => setReportDetail(e.target.value)}
            />
          </div>
          <button type="submit">신고 접수</button>
        </form>

        <h4>내가 접수한 신고 내역 ({myReports.length}건)</h4>
        {myReports.length === 0 ? (
          <p>접수한 신고 내역이 없습니다.</p>
        ) : (
          <ul>
            {myReports.map((r) => (
              <li key={r.REPORT_ID}>
                #{r.REPORT_ID} | [{r.TARGET_TYPE} #{r.TARGET_ID}] 사유: {r.REPORT_REASON} | 상태: {r.REPORT_STATUS}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default NotificationsPage;
