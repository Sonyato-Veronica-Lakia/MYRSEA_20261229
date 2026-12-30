//신고 승인/반려(대상 숨김 포함) + 회원 제재 부여/해제를 한 화면에서 테스트하는 관리자 대시보드 최소 UI

import { useEffect, useState } from 'react';
import {
  fetchAdminReports,
  processAdminReport,
  fetchAdminSanctions,
  createAdminSanction,
  releaseAdminSanction,
  issueArchiveWarning,
} from '../../api/adminApi.js';

function AdminDashboardPage() {
  const [reports, setReports] = useState([]);
  const [sanctions, setSanctions] = useState([]);

  // 제재 부여 폼 상태
  const [memberId, setMemberId] = useState('');
  const [sanctionType, setSanctionType] = useState('SUSPEND_3D');
  const [sanctionReason, setSanctionReason] = useState('');

  // 아카이브 경고 폼 상태
  const [warnTargetType, setWarnTargetType] = useState('WORK');
  const [warnTargetId, setWarnTargetId] = useState('');
  const [warningType, setWarningType] = useState('EMAIL_WARNING');
  const [warningReason, setWarningReason] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadAdminData = async () => {
    setErrorMessage('');
    try {
      const [repRes, sancRes] = await Promise.all([
        fetchAdminReports(),
        fetchAdminSanctions(),
      ]);
      setReports(repRes.data.data || []);
      setSanctions(sancRes.data.data || []);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '관리자 데이터 조회 실패 (ADMIN 권한 계정으로 로그인하세요)');
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleProcessReport = async (reportId, decision, hideTarget = false) => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await processAdminReport(reportId, {
        decision,
        hideTarget,
        adminNote: decision === 'ACCEPTED' ? '관리자 검토 후 승인' : '관리자 검토 후 반려',
      });
      setStatusMessage(res.data.message);
      loadAdminData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '신고 처리 실패');
    }
  };

  const handleCreateSanction = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createAdminSanction({
        memberId: Number(memberId),
        sanctionType,
        sanctionReason,
      });
      setStatusMessage(res.data.message);
      setMemberId('');
      setSanctionReason('');
      loadAdminData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '제재 부여 실패');
    }
  };

  const handleReleaseSanction = async (sanctionId) => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await releaseAdminSanction(sanctionId, { releaseReason: '관리자 조기 해제' });
      setStatusMessage(res.data.message);
      loadAdminData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '제재 해제 실패');
    }
  };

  const handleIssueArchiveWarning = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await issueArchiveWarning({
        targetType: warnTargetType,
        targetId: Number(warnTargetId),
        warningType,
        warningReason,
      });
      setStatusMessage(`${res.data.message} (경고번호: ${res.data.data.warningId})`);
      setWarnTargetId('');
      setWarningReason('');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '아카이브 경고 발송 실패');
    }
  };

  return (
    <div>
      <h2>[ADMIN] 관리자 기능 통합 테스트 (신고 · 제재 · 아카이브 경고)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <div>
        <h3>1. 신고 관리 목록 ({reports.length}건)</h3>
        {reports.length === 0 ? (
          <p>접수된 신고가 없습니다.</p>
        ) : (
          <ul>
            {reports.map((r) => (
              <li key={r.REPORT_ID}>
                <div>
                  <strong>#{r.REPORT_ID} [{r.TARGET_TYPE} #{r.TARGET_ID}]</strong> | 사유: {r.REPORT_REASON} | 상태: <strong>{r.REPORT_STATUS}</strong>
                </div>
                <div>신고자: {r.REPORTER_USERNAME} (@{r.REPORTER_LOGIN_ID}) | 상세: {r.REPORT_DETAIL || '-'}</div>
                {['PENDING', 'UNDER_REVIEW'].includes(r.REPORT_STATUS) && (
                  <div>
                    <button type="button" onClick={() => handleProcessReport(r.REPORT_ID, 'ACCEPTED', true)}>
                      승인 + 대상 숨김
                    </button>{' '}
                    <button type="button" onClick={() => handleProcessReport(r.REPORT_ID, 'REJECTED', false)}>
                      신고 반려
                    </button>
                  </div>
                )}
                <hr />
              </li>
            ))}
          </ul>
        )}
      </div>

      <hr />

      <div>
        <h3>2. 회원 제재 부여</h3>
        <form onSubmit={handleCreateSanction}>
          <div>
            <label>대상 회원 번호 (MEMBER_ID): </label>
            <input type="number" min="1" value={memberId} onChange={(e) => setMemberId(e.target.value)} required />
          </div>
          <div>
            <label>제재 기간/유형: </label>
            <select value={sanctionType} onChange={(e) => setSanctionType(e.target.value)}>
              <option value="SUSPEND_3D">SUSPEND_3D (3일 정지)</option>
              <option value="SUSPEND_7D">SUSPEND_7D (7일 정지)</option>
              <option value="SUSPEND_30D">SUSPEND_30D (30일 정지)</option>
              <option value="PERMANENT">PERMANENT (영구 정지)</option>
            </select>
          </div>
          <div>
            <label>제재 사유 (필수): </label>
            <input type="text" size="40" value={sanctionReason} onChange={(e) => setSanctionReason(e.target.value)} required />
          </div>
          <button type="submit">제재 적용</button>
        </form>

        <h4>제재 이력 목록 ({sanctions.length}건)</h4>
        {sanctions.length === 0 ? (
          <p>제재 이력이 없습니다.</p>
        ) : (
          <ul>
            {sanctions.map((s) => (
              <li key={s.SANCTION_ID}>
                #{s.SANCTION_ID} 회원: {s.USERNAME} (@{s.LOGIN_ID}, 현재상태: {s.MEMBER_STATUS}) | 유형: {s.SANCTION_TYPE} | 제재상태: <strong>{s.SANCTION_STATUS}</strong> | 사유: {s.SANCTION_REASON}{' '}
                {s.SANCTION_STATUS === 'ACTIVE' && (
                  <button type="button" onClick={() => handleReleaseSanction(s.SANCTION_ID)}>
                    제재 해제
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <hr />

      <div>
        <h3>3. 아카이브 부적절 콘텐츠 경고 조치</h3>
        <form onSubmit={handleIssueArchiveWarning}>
          <div>
            <label>대상 유형: </label>
            <select value={warnTargetType} onChange={(e) => setWarnTargetType(e.target.value)}>
              <option value="WORK">WORK (작품)</option>
              <option value="PERSON">PERSON (인물)</option>
              <option value="SERIES">SERIES (시리즈)</option>
            </select>{' '}
            <label>대상 ID: </label>
            <input type="number" min="1" value={warnTargetId} onChange={(e) => setWarnTargetId(e.target.value)} required />
          </div>
          <div>
            <label>조치 유형: </label>
            <select value={warningType} onChange={(e) => setWarningType(e.target.value)}>
              <option value="EMAIL_WARNING">EMAIL_WARNING (이메일 경고만 발송)</option>
              <option value="HIDE">HIDE (경고 + 숨김 처리)</option>
              <option value="SOFT_DELETE">SOFT_DELETE (경고 + 논리 삭제)</option>
            </select>
          </div>
          <div>
            <label>경고 사유 (필수): </label>
            <input type="text" size="40" value={warningReason} onChange={(e) => setWarningReason(e.target.value)} required />
          </div>
          <button type="submit">경고 조치 실행</button>
        </form>
      </div>
    </div>
  );
}

export default AdminDashboardPage;
