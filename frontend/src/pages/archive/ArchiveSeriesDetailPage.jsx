//시리즈 상세

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { fetchArchiveSeriesDetail, fetchEditHistory } from '../../api/archiveApi.js';

function ArchiveSeriesDetailPage() {
  const { seriesId } = useParams();
  const [series, setSeries] = useState(null);
  const [history, setHistory] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
    Promise.all([
      fetchArchiveSeriesDetail(seriesId),
      fetchEditHistory('SERIES', seriesId),
    ])
      .then(([sRes, hRes]) => {
        setSeries(sRes.data.data);
        setHistory(hRes.data.data || []);
      })
      .catch((err) => setErrorMessage(err.response?.data?.message || '시리즈 상세 조회 실패'));
  }, [seriesId]);

  if (errorMessage && !series) {
    return (
      <div>
        <h2>[MYЯSEA] 시리즈 상세</h2>
        <p><strong>[오류]</strong> {errorMessage}</p>
      </div>
    );
  }

  if (!series) return <p>불러오는 중...</p>;

  const sanitizedDesc = series.SERIES_DESCRIPTION
    ? DOMPurify.sanitize(series.SERIES_DESCRIPTION, { ADD_ATTR: ['target', 'rel'] })
    : '';

  return (
    <div>
      <h2>[MYЯSEA] 시리즈 상세 #{series.SERIES_ID} - {series.SERIES_NAME}</h2>
      <p><strong>최초 등록자:</strong> {series.CREATOR_USERNAME} (@{series.CREATOR_LOGIN_ID})</p>

      {sanitizedDesc && (
        <div>
          <strong>시리즈 설명:</strong>
          <div dangerouslySetInnerHTML={{ __html: sanitizedDesc }} />
        </div>
      )}

      <hr />

      <h3>소속 작품 목록 ({series.works?.length || 0}편)</h3>
      {!series.works || series.works.length === 0 ? (
        <p>연결된 작품이 없습니다.</p>
      ) : (
        <ul>
          {series.works.map((w) => (
            <li key={w.WORK_ID}>
              <strong>{w.SERIES_ORDER}번</strong> [{w.RELATION_TYPE || 'MAIN'}]{' '}
              <Link to={`/archive/works/${w.WORK_ID}`}>
                <strong>{w.WORK_TITLE}</strong>
              </Link>{' '}
              ({w.WORK_TYPE})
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

export default ArchiveSeriesDetailPage;
