//본인만 열람 가능한 저장 게시물(/saved) 목록 확인 및 저장 해제 테스트 화면입니다.


import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchSavedPosts, togglePostSave } from '../../api/postApi.js';

function SavedPostsPage() {
  const [savedPosts, setSavedPosts] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  const loadSaved = () => {
    setErrorMessage('');
    fetchSavedPosts()
      .then((res) => setSavedPosts(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '저장 목록 조회 실패'));
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const handleUnsave = async (postId) => {
    try {
      await togglePostSave(postId);
      loadSaved();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '저장 취소 실패');
    }
  };

  return (
    <div>
      <h2>[MYRSEA] SAVED - 내가 저장한 게시물 (본인 전용)</h2>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      {savedPosts.length === 0 ? (
        <p>저장한 게시물이 없습니다.</p>
      ) : (
        <ul>
          {savedPosts.map((item) => (
            <li key={item.SAVED_POST_ID}>
              <div>
                <strong>[{item.POST_TYPE}]</strong>{' '}
                <Link to={`/posts/${item.POST_ID}`}>
                  {item.TITLE || `(제목 없음 #${item.POST_ID})`}
                </Link>{' '}
                - 작성자: {item.USERNAME} (@{item.LOGIN_ID})
              </div>
              <div>
                좋아요: {item.LIKE_COUNT} | 댓글: {item.COMMENT_COUNT}{' '}
                <button type="button" onClick={() => handleUnsave(item.POST_ID)}>
                  저장 취소
                </button>
              </div>
              <hr />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default SavedPostsPage;
