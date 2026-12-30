//작품 유형(WORK_TYPE)을 선택하면 그에 해당하는 
//전용 상세 입력 필드(에피소드 수, 권수, 상영시간, 방송채널, 플랫폼/개발사 등)가 나타나며
//5개 유형별 상세 테이블 1:1 저장을 테스트합니다.

//<textarea> 대신 ArchiveRichEditor를 연결해 
//자유로운 서식과 그림, 링크가 포함된 HTML이 workDescription(CLOB)에 저장되도록 합니다.


import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createArchiveWork, fetchArchiveGenres } from '../../api/archiveApi.js';
import ArchiveRichEditor from '../../components/ArchiveRichEditor.jsx';

function ArchiveWorkCreatePage() {
  const navigate = useNavigate();

  const [workType, setWorkType] = useState('ANIMATION');
  const [workTitle, setWorkTitle] = useState('');
  const [workTitleOriginal, setWorkTitleOriginal] = useState('');
  const [workTitleEn, setWorkTitleEn] = useState('');
  const [country, setCountry] = useState('');
  const [productionCompany, setProductionCompany] = useState('');
  const [workDescription, setWorkDescription] = useState('');

  const [typeDetails, setTypeDetails] = useState({});
  const [genres, setGenres] = useState([]);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    fetchArchiveGenres()
      .then((res) => setGenres(res.data.data || []))
      .catch(() => setGenres([]));
  }, []);

  const handleDetailChange = (key, value) => {
    setTypeDetails((prev) => ({ ...prev, [key]: value }));
  };

  const handleTypeChange = (nextType) => {
    setWorkType(nextType);
    setTypeDetails({});
  };

  const handleToggleGenre = (genreId) => {
    setSelectedGenres((prev) =>
      prev.includes(genreId) ? prev.filter((id) => id !== genreId) : [...prev, genreId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      const res = await createArchiveWork({
        workType,
        workTitle,
        workTitleOriginal,
        workTitleEn,
        country,
        productionCompany,
        workDescription,
        genreIds: selectedGenres,
        typeDetails,
      });
      navigate(`/archive/works/${res.data.data.workId}`);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '작품 등록 실패');
    }
  };

  return (
    <div>
      <h2>[MYЯSEA] 새 아카이브 작품 등록 (리치 에디터 적용)</h2>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label>작품 유형 (WORK_TYPE): </label>
          <select value={workType} onChange={(e) => handleTypeChange(e.target.value)}>
            <option value="ANIMATION">ANIMATION (애니메이션)</option>
            <option value="COMIC">COMIC (만화)</option>
            <option value="MOVIE">MOVIE (영화)</option>
            <option value="DRAMA">DRAMA (드라마)</option>
            <option value="GAME">GAME (게임)</option>
          </select>
        </div>

        <div>
          <label>작품 제목 (필수): </label>
          <input type="text" value={workTitle} onChange={(e) => setWorkTitle(e.target.value)} required />
        </div>
        <div>
          <label>원제 (선택): </label>
          <input type="text" value={workTitleOriginal} onChange={(e) => setWorkTitleOriginal(e.target.value)} />
        </div>
        <div>
          <label>영문제목 (선택): </label>
          <input type="text" value={workTitleEn} onChange={(e) => setWorkTitleEn(e.target.value)} />
        </div>
        <div>
          <label>국가 (선택): </label>
          <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} />
        </div>
        <div>
          <label>제작사 (공통 상세 - 선택): </label>
          <input type="text" value={productionCompany} onChange={(e) => setProductionCompany(e.target.value)} />
        </div>

        <div>
          <label>작품 본문 설명 (글꼴 크기, 굵기, 줄바꿈, 중간 그림, 링크 자유 삽입): </label>
          <ArchiveRichEditor onChange={(html) => setWorkDescription(html)} />
        </div>

        <hr />
        <h4>[{workType}] 유형별 전용 상세 입력 (선택)</h4>

        {workType === 'ANIMATION' && (
          <div>
            <div><label>방영 시작일: </label><input type="date" onChange={(e) => handleDetailChange('broadcastStartDate', e.target.value)} /></div>
            <div><label>방영 종료일: </label><input type="date" onChange={(e) => handleDetailChange('broadcastEndDate', e.target.value)} /></div>
            <div><label>시즌 번호: </label><input type="number" min="1" onChange={(e) => handleDetailChange('seasonNumber', e.target.value)} /></div>
            <div><label>에피소드 수: </label><input type="number" min="1" onChange={(e) => handleDetailChange('episodeCount', e.target.value)} /></div>
          </div>
        )}

        {workType === 'COMIC' && (
          <div>
            <div><label>출판사: </label><input type="text" onChange={(e) => handleDetailChange('publisher', e.target.value)} /></div>
            <div><label>연재 시작일: </label><input type="date" onChange={(e) => handleDetailChange('serializationStartDate', e.target.value)} /></div>
            <div><label>연재 종료일: </label><input type="date" onChange={(e) => handleDetailChange('serializationEndDate', e.target.value)} /></div>
            <div><label>단행본 권수: </label><input type="number" min="1" onChange={(e) => handleDetailChange('volumeCount', e.target.value)} /></div>
            <div><label>총 화수: </label><input type="number" min="1" onChange={(e) => handleDetailChange('chapterCount', e.target.value)} /></div>
          </div>
        )}

        {workType === 'MOVIE' && (
          <div>
            <div><label>개봉일: </label><input type="date" onChange={(e) => handleDetailChange('releaseDate', e.target.value)} /></div>
            <div><label>상영 시간(분): </label><input type="number" min="1" onChange={(e) => handleDetailChange('runningTime', e.target.value)} /></div>
            <div><label>배급사: </label><input type="text" onChange={(e) => handleDetailChange('distributor', e.target.value)} /></div>
          </div>
        )}

        {workType === 'DRAMA' && (
          <div>
            <div><label>방영 시작일: </label><input type="date" onChange={(e) => handleDetailChange('broadcastStartDate', e.target.value)} /></div>
            <div><label>방영 종료일: </label><input type="date" onChange={(e) => handleDetailChange('broadcastEndDate', e.target.value)} /></div>
            <div><label>에피소드 수: </label><input type="number" min="1" onChange={(e) => handleDetailChange('episodeCount', e.target.value)} /></div>
            <div><label>방송 채널: </label><input type="text" onChange={(e) => handleDetailChange('broadcastChannel', e.target.value)} /></div>
          </div>
        )}

        {workType === 'GAME' && (
          <div>
            <div><label>개발사: </label><input type="text" onChange={(e) => handleDetailChange('developer', e.target.value)} /></div>
            <div><label>퍼블리셔: </label><input type="text" onChange={(e) => handleDetailChange('publisher', e.target.value)} /></div>
            <div><label>출시일: </label><input type="date" onChange={(e) => handleDetailChange('gameReleaseDate', e.target.value)} /></div>
            <div><label>플랫폼: </label><input type="text" placeholder="PC, PS5, Switch 등" onChange={(e) => handleDetailChange('platform', e.target.value)} /></div>
          </div>
        )}

        {genres.length > 0 && (
          <div>
            <p>장르 선택 (최대 10개):</p>
            {genres.map((g) => (
              <label key={g.GENRE_ID}>
                <input
                  type="checkbox"
                  checked={selectedGenres.includes(g.GENRE_ID)}
                  onChange={() => handleToggleGenre(g.GENRE_ID)}
                />
                {g.GENRE_NAME}{' '}
              </label>
            ))}
          </div>
        )}

        <div>
          <button type="submit">작품 등록 실행</button>
        </div>
      </form>
    </div>
  );
}

export default ArchiveWorkCreatePage;
