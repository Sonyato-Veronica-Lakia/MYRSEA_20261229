//카테고리별 피드


import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCategories } from '../../api/authApi.js';
import { fetchPosts } from '../../api/postApi.js';

function TopicsPage() {
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [posts, setPosts] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    fetchCategories()
      .then((res) => setCategories(res.data.data || []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setErrorMessage('');
    const params = { sort: 'latest' };
    if (selectedCategoryId) params.categoryId = selectedCategoryId;

    fetchPosts(params)
      .then((res) => setPosts(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '카테고리별 게시물 조회 실패'));
  }, [selectedCategoryId]);

  return (
    <div>
      <h2>[MYRSEA] TOPICS - 카테고리별 피드 (최소 UI)</h2>

      <div>
        <button type="button" onClick={() => setSelectedCategoryId('')} disabled={selectedCategoryId === ''}>
          전체
        </button>{' '}
        {categories.map((c) => (
          <span key={c.CATEGORY_ID}>
            <button
              type="button"
              onClick={() => setSelectedCategoryId(String(c.CATEGORY_ID))}
              disabled={selectedCategoryId === String(c.CATEGORY_ID)}
            >
              {c.CATEGORY_NAME}
            </button>{' '}
          </span>
        ))}
      </div>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}
      <hr />

      {posts.length === 0 ? (
        <p>해당 카테고리에 등록된 게시물이 없습니다.</p>
      ) : (
        <ul>
          {posts.map((p) => (
            <li key={p.POST_ID}>
              <strong>[{p.POST_TYPE}]</strong>{' '}
              <Link to={`/posts/${p.POST_ID}`}>{p.TITLE || `(제목 없음 #${p.POST_ID})`}</Link> —{' '}
              작성자: {p.USERNAME} | 좋아요: {p.LIKE_COUNT}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default TopicsPage;

