//메인 피드(/)에서 최신순(latest)과 인기순(popular, 좋아요 수 기준) 정렬을 전환하며 
//DB에 저장된 게시물 목록을 확인합니다.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPosts } from '../../api/postApi.js';

function PostFeedPage() {
  const [posts, setPosts] = useState([]);
  const [sort, setSort] = useState('latest');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
    fetchPosts(sort)
      .then((res) => setPosts(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '게시물 목록 조회 실패'));
  }, [sort]);

  return (
    <div>
      <h2>[MYRSEA] HOME - 게시물 피드 (기능 테스트용 최소 UI)</h2>

      <div>
        <span>정렬: </span>
        <button type="button" onClick={() => setSort('latest')} disabled={sort === 'latest'}>
          최신순
        </button>{' '}
        <button type="button" onClick={() => setSort('popular')} disabled={sort === 'popular'}>
          인기순 (좋아요 기준)
        </button>{' '}
        <Link to="/posts/new">[+ 새 게시물 작성]</Link>
      </div>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <hr />

      {posts.length === 0 ? (
        <p>등록된 게시물이 없습니다.</p>
      ) : (
        <ul>
          {posts.map((post) => (
            <li key={post.POST_ID}>
              <div>
                <strong>[{post.POST_TYPE}]</strong>{' '}
                <Link to={`/posts/${post.POST_ID}`}>
                  {post.TITLE || `(제목 없음 #${post.POST_ID})`}
                </Link>
              </div>
              <div>
                작성자: {post.USERNAME} (@{post.LOGIN_ID}) | 조회: {post.VIEW_COUNT} | 좋아요: {post.LIKE_COUNT} | 댓글: {post.COMMENT_COUNT}
              </div>
              {post.CONTENT && <p>{post.CONTENT}</p>}
              {post.LINK_URL && <p>링크: {post.LINK_URL}</p>}
              <hr />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default PostFeedPage;
