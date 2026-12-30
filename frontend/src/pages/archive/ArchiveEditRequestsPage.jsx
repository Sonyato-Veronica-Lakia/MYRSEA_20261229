//정보 수정 제안 등록(본인 제안 1차 생략 SKIPPED 확인 포함)과 
//1차 작성자 검토·관리자 최종 검토 버튼 테스트 화면입니다.

import { useEffect, useState } from 'react';
import {
  fetchEditRequests,
  createEditRequest,
  authorReviewEditRequest,
  adminReviewEditRequest,
} from '../../api/archiveApi.js';

function ArchiveEditRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [targetType, setTargetType] = useState('WORK');
  const [targetId, setTargetId] = useState('1');
  const [requestReason, setRequestReason] = useState('');
  const [newTitleOrName, setNewTitleOrName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadRequests = () => {
    fetchEditRequests()
      .then((res) => setRequests(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '수정 제안 목록 조회 실패'));
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const proposedData = {};
    if (targetType === 'WORK') {
      if (newTitleOrName.trim()) proposedData.workTitle = newTitleOrName.trim();
      if (newDescription.trim()) proposedData.workDescription = newDescription.trim();
    } else if (targetType === 'PERSON') {
      if (newTitleOrName.trim()) proposedData.personName = newTitleOrName.trim();
      if (newDescription.trim()) proposedData.personDescription = newDescription.trim();
    } else {
      if (newTitleOrName.trim()) proposedData.seriesName = newTitleOrName.trim();
      if (newDescription.trim()) proposedData.seriesDescription = newDescription.trim();
    }

    try {
      const res = await createEditRequest({
        targetType,
        targetId: Number(targetId),
        requestReason,
        proposedData,
      });
      setStatusMessage(res.data.message);
      setRequestReason('');
      setNewTitleOrName('');
      setNewDescription('');
      loadRequests();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '수정 제안 등록 실패');
    }
  };

  const handleAuthorApprove = async (id) => {
    setErrorMessage('');
    try {
      const res = await authorReviewEditRequest(id, { decision: 'APPROVE', authorNote: '1차 승인 확인' });
      setStatusMessage(res.data.message);
      loadRequests();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '1차 검토 실패');
    }
  };

  const handleAdminApprove = async (id) => {
    setErrorMessage('');
    try {
      const res = await adminReviewEditRequest(id, { decision: 'APPROVE', adminNote: '관리자 최종 승인' });
      setStatusMessage(res.data.message);
      loadRequests();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '관리자 최종 승인 실패');
    }
  };

  return (
    <div>
      <h2>[MYЯSEA] 정보 수정 제안 등록 및 2단계 검토 (최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label>대상 유형: </label>
          <select value={targetType} onChange={(e) => setTargetType(e.target.value)}>
            <option value="WORK">WORK (작품)</option>
            <option value="PERSON">PERSON (인물)</option>
            <option value="SERIES">SERIES (시리즈)</option>
          </select>
        </div>
        <div>
          <label>대상 ID: </label>
          <input type="number" min="1" value={targetId} onChange={(e) => setTargetId(e.target.value)} required />
        </div>
        <div>
          <label>변경할 제목/이름 (선택): </label>
          <input type="text" value={newTitleOrName} onChange={(e) => setNewTitleOrName(e.target.value)} />
        </div>
        <div>
          <label>변경할 설명 (선택): </label>
          <input type="text" size="40" value={newDescription} onChange={(e) => setNewDescription(e.target.value)} />
        </div>
        <div>
          <label>수정 제안 사유 (필수): </label>
          <input type="text" size="40" value={requestReason} onChange={(e) => setRequestReason(e.target.value)} required />
        </div>
        <button type="submit">수정 제안 등록</button>
      </form>

      <hr />

      <h3>수정 제안 목록 ({requests.length}건)</h3>
      {requests.length === 0 ? (
        <p>등록된 수정 제안이 없습니다.</p>
      ) : (
        <ul>
          {requests.map((r) => (
            <li key={r.EDIT_REQUEST_ID}>
              <div>
                <strong>#{r.EDIT_REQUEST_ID} [{r.TARGET_TYPE} #{r.TARGET_ID}]</strong> | 상태: <strong>{r.REQUEST_STATUS}</strong> (1차방식: {r.AUTHOR_REVIEW_METHOD || '-'})
              </div>
              <div>제안자: {r.REQUESTER_USERNAME} | 사유: {r.REQUEST_REASON}</div>
              <div>제안내용: {r.PROPOSED_DATA}</div>
              <div>
                {r.REQUEST_STATUS === 'PENDING_AUTHOR' && (
                  <button type="button" onClick={() => handleAuthorApprove(r.EDIT_REQUEST_ID)}>
                    작성자 1차 승인
                  </button>
                )}{' '}
                {r.REQUEST_STATUS === 'AUTHOR_APPROVED' && (
                  <button type="button" onClick={() => handleAdminApprove(r.EDIT_REQUEST_ID)}>
                    관리자 최종 승인 (원본 반영)
                  </button>
                )}
              </div>
              <hr />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ArchiveEditRequestsPage;
