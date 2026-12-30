// 시리즈 등록 및 목록 조회 테스트 화면입니다.

import { useEffect, useState } from 'react';
import {
  fetchArchiveSeries,
  createArchiveSeries,
  addWorkToSeries,
} from '../../api/archiveApi.js';

function ArchiveSeriesPage() {
  const [seriesList, setSeriesList] = useState([]);
  const [seriesName, setSeriesName] = useState('');
  const [seriesDescription, setSeriesDescription] = useState('');

  // 시리즈-작품 연결 상태
  const [targetSeriesId, setTargetSeriesId] = useState('');
  const [targetWorkId, setTargetWorkId] = useState('');
  const [seriesOrder, setSeriesOrder] = useState('1');
  const [relationType, setRelationType] = useState('MAIN');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadSeries = () => {
    fetchArchiveSeries()
      .then((res) => setSeriesList(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '시리즈 목록 조회 실패'));
  };

  useEffect(() => {
    loadSeries();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createArchiveSeries({ seriesName, seriesDescription });
      setStatusMessage(`${res.data.message} (시리즈번호: ${res.data.data.seriesId})`);
      setSeriesName('');
      setSeriesDescription('');
      loadSeries();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '시리즈 등록 실패');
    }
  };

  const handleLinkWork = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await addWorkToSeries(targetSeriesId, {
        workId: Number(targetWorkId),
        seriesOrder: Number(seriesOrder),
        relationType,
      });
      setStatusMessage(res.data.message);
      setTargetWorkId('');
      loadSeries();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '시리즈 작품 연결 실패');
    }
  };

  return (
    <div>
      <h2>[MYЯSEA] 아카이브 시리즈 등록 및 작품 연결 (최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleCreate}>
        <h3>1. 새 시리즈 등록</h3>
        <div><label>시리즈 이름 (필수): </label><input type="text" value={seriesName} onChange={(e) => setSeriesName(e.target.value)} required /></div>
        <div><label>시리즈 설명 (선택): </label><input type="text" size="40" value={seriesDescription} onChange={(e) => setSeriesDescription(e.target.value)} /></div>
        <button type="submit">시리즈 등록</button>
      </form>

      <hr />

      <form onSubmit={handleLinkWork}>
        <h3>2. 시리즈에 작품 연결</h3>
        <div>
          <label>시리즈 ID: </label>
          <input type="number" min="1" value={targetSeriesId} onChange={(e) => setTargetSeriesId(e.target.value)} required />{' '}
          <label>작품 ID: </label>
          <input type="number" min="1" value={targetWorkId} onChange={(e) => setTargetWorkId(e.target.value)} required />{' '}
          <label>순서: </label>
          <input type="number" min="1" value={seriesOrder} onChange={(e) => setSeriesOrder(e.target.value)} required />{' '}
          <select value={relationType} onChange={(e) => setRelationType(e.target.value)}>
            <option value="MAIN">MAIN (본편)</option>
            <option value="SEQUEL">SEQUEL (후속작)</option>
            <option value="PREQUEL">PREQUEL (전작)</option>
            <option value="SIDE_STORY">SIDE_STORY (외전)</option>
            <option value="REMAKE">REMAKE (리메이크)</option>
          </select>{' '}
          <button type="submit">작품 연결</button>
        </div>
      </form>

      <hr />

      <h3>등록된 시리즈 목록 ({seriesList.length}개)</h3>
      {seriesList.length === 0 ? (
        <p>등록된 시리즈가 없습니다.</p>
      ) : (
        <ul>
          {seriesList.map((s) => (
            <li key={s.SERIES_ID}>
              #{s.SERIES_ID} <strong>{s.SERIES_NAME}</strong> (소속 작품: {s.WORK_COUNT}개)
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ArchiveSeriesPage;
