//탐색

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPosts } from '../../api/postApi.js';

function DiscoverPage() {
  const [posts, setPosts] = useState([]);
  const [sort, setSort] = useState('popular');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
    fetchPosts({ sort })
      .then((res) => setPosts(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '탐색 목록 조회 실패'));
  }, [sort]);

  return (
    <div>
      <h2>[MYRSEA] DISCOVER - 전체 공개 탐색 (최소 UI)</h2>
      <div>
        <button type="button" onClick={() => setSort('popular')} disabled={sort === 'popular'}>
          인기순 (좋아요 기준)
        </button>{' '}
        <button type="button" onClick={() => setSort('latest')} disabled={sort === 'latest'}>
          최신순
        </button>
      </div>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}
      <hr />

      {posts.length === 0 ? (
        <p>탐색할 게시물이 없습니다.</p>
      ) : (
        <ul>
          {posts.map((p) => (
            <li key={p.POST_ID}>
              <strong>[{p.POST_TYPE}]</strong>{' '}
              <Link to={`/posts/${p.POST_ID}`}>{p.TITLE || `(제목 없음 #${p.POST_ID})`}</Link> —{' '}
              작성자: {p.USERNAME} | 좋아요: {p.LIKE_COUNT} | 댓글: {p.COMMENT_COUNT}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default DiscoverPage;
