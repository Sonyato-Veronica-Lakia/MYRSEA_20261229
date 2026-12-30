//작품 목록 조회, 유형별 필터(ALL, ANIMATION, COMIC, MOVIE, DRAMA, GAME), 
//제목 검색 및 추천/비추천 집계 확인 화면입니다

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchArchiveWorks } from '../../api/archiveApi.js';

function ArchiveWorksPage() {
  const [works, setWorks] = useState([]);
  const [workType, setWorkType] = useState('');
  const [keyword, setKeyword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadWorks = () => {
    setErrorMessage('');
    const params = {};
    if (workType) params.workType = workType;
    if (keyword.trim()) params.q = keyword.trim();

    fetchArchiveWorks(params)
      .then((res) => setWorks(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '작품 목록 조회 실패'));
  };

  useEffect(() => {
    loadWorks();
  }, [workType]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadWorks();
  };

  return (
    <div>
      <h2>[MYЯSEA] 아카이브 작품 목록 (기능 테스트용 최소 UI)</h2>

      <div>
        <label>유형 필터: </label>
        <select value={workType} onChange={(e) => setWorkType(e.target.value)}>
          <option value="">전체 (ALL)</option>
          <option value="ANIMATION">ANIMATION (애니메이션)</option>
          <option value="COMIC">COMIC (만화)</option>
          <option value="MOVIE">MOVIE (영화)</option>
          <option value="DRAMA">DRAMA (드라마)</option>
          <option value="GAME">GAME (게임)</option>
        </select>{' '}
        <Link to="/archive/works/new">[+ 새 작품 등록]</Link>
      </div>

      <form onSubmit={handleSearch}>
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="작품 제목 검색"
        />{' '}
        <button type="submit">검색</button>
      </form>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <hr />

      {works.length === 0 ? (
        <p>등록된 아카이브 작품이 없습니다.</p>
      ) : (
        <ul>
          {works.map((w) => (
            <li key={w.WORK_ID}>
              <div>
                <strong>[{w.WORK_TYPE}]</strong>{' '}
                <Link to={`/archive/works/${w.WORK_ID}`}>{w.WORK_TITLE}</Link>
                {w.WORK_TITLE_ORIGINAL && ` (${w.WORK_TITLE_ORIGINAL})`}
              </div>
              <div>
                국가: {w.COUNTRY || '-'} | 등록자: {w.CREATOR_USERNAME} (@{w.CREATOR_LOGIN_ID}) | LIKE: {w.LIKE_COUNT} / DISLIKE: {w.DISLIKE_COUNT}
              </div>
              <hr />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ArchiveWorksPage;
