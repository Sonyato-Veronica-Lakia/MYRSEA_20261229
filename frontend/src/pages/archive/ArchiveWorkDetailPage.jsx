//작품 상세 및 유형별 상세 데이터 확인, 
//그리고 회원당 1개 평가(LIKE / DISLIKE + 이유 필수) 작성 및 수정 테스트 화면입니다.

//WORK_DESCRIPTION에 저장된 HTML 서식, 중간 그림, 하이퍼링크를 
//악성 스크립트 차단(DOMPurify.sanitize) 후 블로그 본문처럼 렌더링합니다.

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  fetchArchiveWorkDetail,
  upsertArchiveReview,
  addWorkCredit,
  deleteArchiveWork,
} from '../../api/archiveApi.js';

function formatDateDisplay(isoStr) {
  if (!isoStr) return '-';
  return String(isoStr).slice(0, 10);
}

function renderTypeDetails(workType, td) {
  if (!td) return null;

  if (workType === 'ANIMATION') {
    return (
      <ul>
        <li><strong>방영 기간:</strong> {formatDateDisplay(td.BROADCAST_START_DATE)} ~ {formatDateDisplay(td.BROADCAST_END_DATE)}</li>
        <li><strong>시즌 번호:</strong> {td.SEASON_NUMBER ?? '-'}</li>
        <li><strong>에피소드 수:</strong> {td.EPISODE_COUNT ? `${td.EPISODE_COUNT}화` : '-'}</li>
      </ul>
    );
  }
  if (workType === 'COMIC') {
    return (
      <ul>
        <li><strong>출판사:</strong> {td.PUBLISHER || '-'}</li>
        <li><strong>연재 기간:</strong> {formatDateDisplay(td.SERIALIZATION_START_DATE)} ~ {formatDateDisplay(td.SERIALIZATION_END_DATE)}</li>
        <li><strong>단행본 권수 / 총 화수:</strong> {td.VOLUME_COUNT ? `${td.VOLUME_COUNT}권` : '-'} / {td.CHAPTER_COUNT ? `${td.CHAPTER_COUNT}화` : '-'}</li>
      </ul>
    );
  }
  if (workType === 'MOVIE') {
    return (
      <ul>
        <li><strong>개봉일:</strong> {formatDateDisplay(td.RELEASE_DATE)}</li>
        <li><strong>상영 시간:</strong> {td.RUNNING_TIME ? `${td.RUNNING_TIME}분` : '-'}</li>
        <li><strong>배급사:</strong> {td.DISTRIBUTOR || '-'}</li>
      </ul>
    );
  }
  if (workType === 'DRAMA') {
    return (
      <ul>
        <li><strong>방영 기간:</strong> {formatDateDisplay(td.BROADCAST_START_DATE)} ~ {formatDateDisplay(td.BROADCAST_END_DATE)}</li>
        <li><strong>에피소드 수:</strong> {td.EPISODE_COUNT ? `${td.EPISODE_COUNT}부작` : '-'}</li>
        <li><strong>방송 채널:</strong> {td.BROADCAST_CHANNEL || '-'}</li>
      </ul>
    );
  }
  if (workType === 'GAME') {
    return (
      <ul>
        <li><strong>개발사 / 퍼블리셔:</strong> {td.DEVELOPER || '-'} / {td.PUBLISHER || '-'}</li>
        <li><strong>출시일:</strong> {formatDateDisplay(td.GAME_RELEASE_DATE)}</li>
        <li><strong>플랫폼:</strong> {td.PLATFORM || '-'}</li>
      </ul>
    );
  }
  return null;
}

function ArchiveWorkDetailPage() {
  const { workId } = useParams();
  const navigate = useNavigate();
  const [work, setWork] = useState(null);

  const [personId, setPersonId] = useState('');
  const [roleName, setRoleName] = useState('');
  const [characterName, setCharacterName] = useState('');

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

  const handleDeleteWork = async () => {
    if (!window.confirm('이 아카이브 작품을 삭제하시겠습니까?')) return;
    try {
      await deleteArchiveWork(workId);
      navigate('/archive/works');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '작품 삭제 실패');
    }
  };

  const handleAddCredit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await addWorkCredit(workId, {
        personId: Number(personId),
        roleName,
        characterName,
      });
      setStatusMessage(res.data.message);
      setPersonId('');
      setRoleName('');
      setCharacterName('');
      loadWork();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '크레딧 연결 실패');
    }
  };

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

  const sanitizedDescription = work.WORK_DESCRIPTION
    ? DOMPurify.sanitize(work.WORK_DESCRIPTION, {
        ADD_ATTR: ['target', 'rel'],
      })
    : '';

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

        {sanitizedDescription && (
          <div>
            <strong>본문 설명:</strong>
            <div dangerouslySetInnerHTML={{ __html: sanitizedDescription }} />
          </div>
        )}

        {work.typeDetails && (
          <div>
            <strong>[{work.WORK_TYPE}] 전용 상세 정보:</strong>
            {renderTypeDetails(work.WORK_TYPE, work.typeDetails)}
          </div>
        )}

        <div>
          <button type="button" onClick={() => navigate(`/archive/works/${work.WORK_ID}/edit`)}>
            작품 수정
          </button>{' '}
          <button type="button" onClick={() => navigate('/archive/edit-requests')}>
            정보 수정 제안
          </button>{' '}
          <button type="button" onClick={handleDeleteWork}>
            작품 삭제
          </button>
        </div>
      </div>

      <hr />

      <div>
        <h3>참여 크레딧 ({work.credits?.length || 0}명)</h3>
        {!work.credits || work.credits.length === 0 ? (
          <p>연결된 인물 크레딧이 없습니다.</p>
        ) : (
          <ul>
            {work.credits.map((c) => (
              <li key={c.CREDIT_ID}>
                <strong>[{c.ROLE_NAME}]</strong> {c.PERSON_NAME} (인물 #{c.PERSON_ID})
                {c.CHARACTER_NAME && ` — 배역: ${c.CHARACTER_NAME}`}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddCredit}>
          <input
            type="number"
            min="1"
            placeholder="인물 ID (예: 1)"
            value={personId}
            onChange={(e) => setPersonId(e.target.value)}
            required
          />{' '}
          <input
            type="text"
            placeholder="역할명 (예: 주연, 감독)"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            required
          />{' '}
          <input
            type="text"
            placeholder="배역명 (선택, 예: 호죠 에무)"
            value={characterName}
            onChange={(e) => setCharacterName(e.target.value)}
          />{' '}
          <button type="submit">크레딧 연결</button>
        </form>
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
