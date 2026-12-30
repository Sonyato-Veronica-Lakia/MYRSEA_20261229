// 인물 상세 페이지

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { fetchArchivePersonDetail, fetchEditHistory } from '../../api/archiveApi.js';

function ArchivePersonDetailPage() {
  const { personId } = useParams();
  const [person, setPerson] = useState(null);
  const [history, setHistory] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
    Promise.all([
      fetchArchivePersonDetail(personId),
      fetchEditHistory('PERSON', personId),
    ])
      .then(([pRes, hRes]) => {
        setPerson(pRes.data.data);
        setHistory(hRes.data.data || []);
      })
      .catch((err) => setErrorMessage(err.response?.data?.message || '인물 상세 조회 실패'));
  }, [personId]);

  if (errorMessage && !person) {
    return (
      <div>
        <h2>[MYЯSEA] 인물 상세</h2>
        <p><strong>[오류]</strong> {errorMessage}</p>
      </div>
    );
  }

  if (!person) return <p>불러오는 중...</p>;

  const sanitizedDesc = person.PERSON_DESCRIPTION
    ? DOMPurify.sanitize(person.PERSON_DESCRIPTION, { ADD_ATTR: ['target', 'rel'] })
    : '';

  return (
    <div>
      <h2>[MYЯSEA] 인물 상세 #{person.PERSON_ID} - {person.PERSON_NAME}</h2>
      <p><strong>원어 / 영문 이름:</strong> {person.PERSON_NAME_ORIGINAL || '-'} / {person.PERSON_NAME_EN || '-'}</p>
      <p><strong>국적:</strong> {person.NATIONALITY || '-'}</p>
      <p><strong>생년월일:</strong> {person.BIRTH_DATE ? person.BIRTH_DATE.slice(0, 10) : '-'}</p>
      <p><strong>최초 등록자:</strong> {person.CREATOR_USERNAME} (@{person.CREATOR_LOGIN_ID})</p>

      {sanitizedDesc && (
        <div>
          <strong>인물 소개:</strong>
          <div dangerouslySetInnerHTML={{ __html: sanitizedDesc }} />
        </div>
      )}

      <hr />

      <h3>참여 작품 필모그래피 ({person.credits?.length || 0}건)</h3>
      {!person.credits || person.credits.length === 0 ? (
        <p>연결된 참여 작품이 없습니다.</p>
      ) : (
        <ul>
          {person.credits.map((c) => (
            <li key={c.CREDIT_ID}>
              <Link to={`/archive/works/${c.WORK_ID}`}>
                [{c.WORK_TYPE}] <strong>{c.WORK_TITLE}</strong>
              </Link>{' '}
              — 역할: {c.ROLE_NAME} {c.CHARACTER_NAME && `(배역: ${c.CHARACTER_NAME})`}
            </li>
          ))}
        </ul>
      )}

      <hr />

      <h3>변경 이력 ({history.length}건)</h3>
      <ul>
        {history.map((h) => (
          <li key={h.HISTORY_ID}>
            [{h.CHANGE_TYPE}] {h.CHANGE_REASON || '-'} (수정자: {h.CHANGER_USERNAME})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default ArchivePersonDetailPage;
