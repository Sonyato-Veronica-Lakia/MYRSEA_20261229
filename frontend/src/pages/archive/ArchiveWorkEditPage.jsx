// 기존 작품 데이터 및 리치 에디터 본문을 불러와 수정하는 전용 페이지

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fetchArchiveWorkDetail, updateArchiveWork } from '../../api/archiveApi.js';
import ArchiveRichEditor from '../../components/ArchiveRichEditor.jsx';

function formatDateInput(isoStr) {
  if (!isoStr) return '';
  return String(isoStr).slice(0, 10);
}

function ArchiveWorkEditPage() {
  const { workId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [workType, setWorkType] = useState('');
  const [workTitle, setWorkTitle] = useState('');
  const [workTitleOriginal, setWorkTitleOriginal] = useState('');
  const [workTitleEn, setWorkTitleEn] = useState('');
  const [country, setCountry] = useState('');
  const [productionCompany, setProductionCompany] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [typeDetails, setTypeDetails] = useState({});
  const [changeReason, setChangeReason] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    fetchArchiveWorkDetail(workId)
      .then((res) => {
        const w = res.data.data;
        const td = w.typeDetails || {};

        setWorkType(w.WORK_TYPE || '');
        setWorkTitle(w.WORK_TITLE || '');
        setWorkTitleOriginal(w.WORK_TITLE_ORIGINAL || '');
        setWorkTitleEn(w.WORK_TITLE_EN || '');
        setCountry(w.COUNTRY || '');
        setProductionCompany(w.PRODUCTION_COMPANY || '');
        setWorkDescription(w.WORK_DESCRIPTION || '');

        setTypeDetails({
          broadcastStartDate: formatDateInput(td.BROADCAST_START_DATE),
          broadcastEndDate: formatDateInput(td.BROADCAST_END_DATE),
          seasonNumber: td.SEASON_NUMBER ?? '',
          episodeCount: td.EPISODE_COUNT ?? '',
          publisher: td.PUBLISHER || '',
          serializationStartDate: formatDateInput(td.SERIALIZATION_START_DATE),
          serializationEndDate: formatDateInput(td.SERIALIZATION_END_DATE),
          volumeCount: td.VOLUME_COUNT ?? '',
          chapterCount: td.CHAPTER_COUNT ?? '',
          releaseDate: formatDateInput(td.RELEASE_DATE),
          runningTime: td.RUNNING_TIME ?? '',
          distributor: td.DISTRIBUTOR || '',
          broadcastChannel: td.BROADCAST_CHANNEL || '',
          developer: td.DEVELOPER || '',
          gameReleaseDate: formatDateInput(td.GAME_RELEASE_DATE),
          platform: td.PLATFORM || '',
        });
      })
      .catch((err) => setErrorMessage(err.response?.data?.message || '작품 정보 불러오기 실패'))
      .finally(() => setLoading(false));
  }, [workId]);

  const handleDetailChange = (key, value) => {
    setTypeDetails((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      await updateArchiveWork(workId, {
        workTitle,
        workTitleOriginal,
        workTitleEn,
        country,
        productionCompany,
        workDescription,
        typeDetails,
        changeReason,
      });
      navigate(`/archive/works/${workId}`);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '작품 수정 실패');
    }
  };

  if (loading) return <p>작품 정보를 불러오는 중...</p>;

  return (
    <div>
      <h2>[MYЯSEA] 아카이브 작품 수정 #{workId} ({workType})</h2>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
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
          <label>제작사 (선택): </label>
          <input type="text" value={productionCompany} onChange={(e) => setProductionCompany(e.target.value)} />
        </div>
        <div>
          <label>수정 사유 (이력 기록용, 선택): </label>
          <input
            type="text"
            size="40"
            value={changeReason}
            onChange={(e) => setChangeReason(e.target.value)}
            placeholder="예: 방송 채널 및 에피소드 정보 보완"
          />
        </div>

        <hr />
        <h4>[{workType}] 유형별 전용 상세 수정</h4>

        {workType === 'ANIMATION' && (
          <div>
            <div><label>방영 시작일: </label><input type="date" value={typeDetails.broadcastStartDate} onChange={(e) => handleDetailChange('broadcastStartDate', e.target.value)} /></div>
            <div><label>방영 종료일: </label><input type="date" value={typeDetails.broadcastEndDate} onChange={(e) => handleDetailChange('broadcastEndDate', e.target.value)} /></div>
            <div><label>시즌 번호: </label><input type="number" min="1" value={typeDetails.seasonNumber} onChange={(e) => handleDetailChange('seasonNumber', e.target.value)} /></div>
            <div><label>에피소드 수: </label><input type="number" min="1" value={typeDetails.episodeCount} onChange={(e) => handleDetailChange('episodeCount', e.target.value)} /></div>
          </div>
        )}

        {workType === 'COMIC' && (
          <div>
            <div><label>출판사: </label><input type="text" value={typeDetails.publisher} onChange={(e) => handleDetailChange('publisher', e.target.value)} /></div>
            <div><label>연재 시작일: </label><input type="date" value={typeDetails.serializationStartDate} onChange={(e) => handleDetailChange('serializationStartDate', e.target.value)} /></div>
            <div><label>연재 종료일: </label><input type="date" value={typeDetails.serializationEndDate} onChange={(e) => handleDetailChange('serializationEndDate', e.target.value)} /></div>
            <div><label>단행본 권수: </label><input type="number" min="1" value={typeDetails.volumeCount} onChange={(e) => handleDetailChange('volumeCount', e.target.value)} /></div>
            <div><label>총 화수: </label><input type="number" min="1" value={typeDetails.chapterCount} onChange={(e) => handleDetailChange('chapterCount', e.target.value)} /></div>
          </div>
        )}

        {workType === 'MOVIE' && (
          <div>
            <div><label>개봉일: </label><input type="date" value={typeDetails.releaseDate} onChange={(e) => handleDetailChange('releaseDate', e.target.value)} /></div>
            <div><label>상영 시간(분): </label><input type="number" min="1" value={typeDetails.runningTime} onChange={(e) => handleDetailChange('runningTime', e.target.value)} /></div>
            <div><label>배급사: </label><input type="text" value={typeDetails.distributor} onChange={(e) => handleDetailChange('distributor', e.target.value)} /></div>
          </div>
        )}

        {workType === 'DRAMA' && (
          <div>
            <div><label>방영 시작일: </label><input type="date" value={typeDetails.broadcastStartDate} onChange={(e) => handleDetailChange('broadcastStartDate', e.target.value)} /></div>
            <div><label>방영 종료일: </label><input type="date" value={typeDetails.broadcastEndDate} onChange={(e) => handleDetailChange('broadcastEndDate', e.target.value)} /></div>
            <div><label>에피소드 수: </label><input type="number" min="1" value={typeDetails.episodeCount} onChange={(e) => handleDetailChange('episodeCount', e.target.value)} /></div>
            <div><label>방송 채널: </label><input type="text" value={typeDetails.broadcastChannel} onChange={(e) => handleDetailChange('broadcastChannel', e.target.value)} /></div>
          </div>
        )}

        {workType === 'GAME' && (
          <div>
            <div><label>개발사: </label><input type="text" value={typeDetails.developer} onChange={(e) => handleDetailChange('developer', e.target.value)} /></div>
            <div><label>퍼블리셔: </label><input type="text" value={typeDetails.publisher} onChange={(e) => handleDetailChange('publisher', e.target.value)} /></div>
            <div><label>출시일: </label><input type="date" value={typeDetails.gameReleaseDate} onChange={(e) => handleDetailChange('gameReleaseDate', e.target.value)} /></div>
            <div><label>플랫폼: </label><input type="text" value={typeDetails.platform} onChange={(e) => handleDetailChange('platform', e.target.value)} /></div>
          </div>
        )}

        <div>
          <label>작품 본문 설명 (리치 에디터): </label>
          <ArchiveRichEditor
            initialContent={workDescription}
            onChange={(html) => setWorkDescription(html)}
          />
        </div>

        <div>
          <button type="submit">작품 수정 저장</button>{' '}
          <button type="button" onClick={() => navigate(`/archive/works/${workId}`)}>취소</button>
        </div>
      </form>
    </div>
  );
}

export default ArchiveWorkEditPage;
