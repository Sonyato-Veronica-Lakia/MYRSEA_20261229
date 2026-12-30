//작품 상세 및 유형별 상세 데이터 확인, 
//그리고 회원당 1개 평가(LIKE / DISLIKE + 이유 필수) 작성 및 수정 테스트 화면입니다.


import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchArchiveWorkDetail, upsertArchiveReview } from '../../api/archiveApi.js';

function ArchiveWorkDetailPage() {
  const { workId } = useParams();
  const [work, setWork] = useState(null);
  const [reviewType, setReviewType] = useState('LIKE');
  const [reviewReason, setReviewReason] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadWork = () => {
    setErrorMessage('');
    fetchArchiveWorkDetail(workId)
      .then((res) => setWork(res.data.data))
      .catch((err) => setErrorMessage(err.response?.data?.message || '작품 상세 조회 실패'));
  };

  useEffect(() => {
    loadWork();
  }, [workId]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await upsertArchiveReview(workId, { reviewType, reviewReason });
      setStatusMessage(res.data.message);
      setReviewReason('');
      loadWork();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '평가 등록 실패');
    }
  };

  if (errorMessage && !work) {
    return (
      <div>
        <h2>[MYЯSEA] 작품 상세</h2>
        <p><strong>[오류]</strong> {errorMessage}</p>
      </div>
    );
  }

  if (!work) return <p>불러오는 중...</p>;

  return (
    <div>
      <h2>[MYЯSEA] 작품 상세 #{work.WORK_ID} - {work.WORK_TITLE}</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <div>
        <p><strong>유형:</strong> {work.WORK_TYPE}</p>
        <p><strong>원제 / 영문제목:</strong> {work.WORK_TITLE_ORIGINAL || '-'} / {work.WORK_TITLE_EN || '-'}</p>
        <p><strong>국가 / 제작사:</strong> {work.COUNTRY || '-'} / {work.PRODUCTION_COMPANY || '-'}</p>
        <p><strong>최초 등록자:</strong> {work.CREATOR_USERNAME} (@{work.CREATOR_LOGIN_ID})</p>
        {work.WORK_DESCRIPTION && (
          <div>
            <strong>설명:</strong>
            <pre>{work.WORK_DESCRIPTION}</pre>
          </div>
        )}

        {work.typeDetails && (
          <div>
            <strong>[{work.WORK_TYPE}] 전용 상세 데이터:</strong>
            <pre>{JSON.stringify(work.typeDetails, null, 2)}</pre>
          </div>
        )}
      </div>

      <hr />

      <div>
        <h3>작품 평가 (LIKE / DISLIKE - 이유 필수, 회원당 1개)</h3>
        <form onSubmit={handleReviewSubmit}>
          <div>
            <label>평가 선택: </label>
            <select value={reviewType} onChange={(e) => setReviewType(e.target.value)}>
              <option value="LIKE">LIKE (추천)</option>
              <option value="DISLIKE">DISLIKE (비추천)</option>
            </select>
          </div>
          <div>
            <label>평가 이유 (필수, 최대 500자): </label>
            <br />
            <textarea
              rows="3"
              cols="50"
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              placeholder="이 작품을 추천하거나 비추천하는 이유를 구체적으로 작성해 주세요"
              required
            />
          </div>
          <button type="submit">평가 등록 / 수정</button>
        </form>

        <h4>등록된 평가 목록 ({work.reviews?.length || 0}건)</h4>
        {!work.reviews || work.reviews.length === 0 ? (
          <p>아직 등록된 평가가 없습니다.</p>
        ) : (
          <ul>
            {work.reviews.map((rv) => (
              <li key={rv.REVIEW_ID}>
                <strong>[{rv.REVIEW_TYPE}]</strong> {rv.USERNAME} (@{rv.LOGIN_ID}) — {rv.REVIEW_REASON}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default ArchiveWorkDetailPage;
