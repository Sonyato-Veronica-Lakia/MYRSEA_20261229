//게시물 상세 내용, 첨부 이미지(/uploads/...), 카테고리/태그, 게시물 삭제, 
//그리고 댓글 및 1단계 대댓글 작성·삭제 기능을 테스트합니다.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fetchPostDetail,
  deletePost,
  togglePostLike,
  togglePostSave,
  fetchComments,
  createComment,
  deleteComment,
} from '../../api/postApi.js';

const BACKEND_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/api$/, '');

function PostDetailPage() {
  const { postId } = useParams();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentInput, setCommentInput] = useState('');
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyInput, setReplyInput] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadData = async () => {
    setErrorMessage('');
    try {
      const [postRes, commentsRes] = await Promise.all([
        fetchPostDetail(postId),
        fetchComments(postId),
      ]);
      setPost(postRes.data.data);
      setComments(commentsRes.data.data || []);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '게시물 조회 실패');
    }
  };

  useEffect(() => {
    loadData();
  }, [postId]);

  const handleToggleLike = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await togglePostLike(postId);
      setPost((prev) => ({
        ...prev,
        LIKE_COUNT: res.data.data.likeCount,
      }));
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '좋아요 처리 실패');
    }
  };

  const handleToggleSave = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await togglePostSave(postId);
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '저장 처리 실패');
    }
  };

  const handleDeletePost = async () => {
    if (!window.confirm('게시물을 삭제하시겠습니까?')) return;
    try {
      await deletePost(postId);
      navigate('/');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '게시물 삭제 실패');
    }
  };

  const handleCreateComment = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createComment(postId, { content: commentInput });
      setCommentInput('');
      setStatusMessage(res.data.message);
      await loadData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '댓글 등록 실패');
    }
  };

  const handleCreateReply = async (e, parentCommentId) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createComment(postId, {
        parentCommentId,
        content: replyInput,
      });
      setReplyInput('');
      setReplyTargetId(null);
      setStatusMessage(res.data.message);
      await loadData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '대댓글 등록 실패');
    }
  };

  const handleDeleteComment = async (commentId) => {
    setErrorMessage('');
    try {
      await deleteComment(postId, commentId);
      await loadData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '댓글 삭제 실패');
    }
  };

  if (errorMessage && !post) {
    return (
      <div>
        <h2>[MYRSEA] 게시물 상세</h2>
        <p><strong>[오류]</strong> {errorMessage}</p>
      </div>
    );
  }

  if (!post) {
    return <p>불러오는 중...</p>;
  }

  return (
    <div>
      <h2>[MYRSEA] 게시물 상세 #{post.POST_ID}</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <div>
        <p><strong>유형:</strong> {post.POST_TYPE}</p>
        <p><strong>제목:</strong> {post.TITLE || '(제목 없음)'}</p>
        <p>
          <strong>작성자:</strong>{' '}
          <Link to={`/profile/${post.LOGIN_ID}`}>{post.USERNAME} (@{post.LOGIN_ID})</Link>
        </p>
        <p>
          <strong>조회수:</strong> {post.VIEW_COUNT} |{' '}
          <strong>좋아요:</strong> {post.LIKE_COUNT} |{' '}
          <strong>댓글수:</strong> {post.COMMENT_COUNT}
        </p>
        {post.CONTENT && (
          <div>
            <strong>본문:</strong>
            <pre>{post.CONTENT}</pre>
          </div>
        )}
        {post.LINK_URL && (
          <p>
            <strong>링크:</strong> <a href={post.LINK_URL} target="_blank" rel="noreferrer">{post.LINK_URL}</a>
          </p>
        )}

        {post.images && post.images.length > 0 && (
          <div>
            <strong>첨부 이미지 ({post.images.length}장):</strong>
            <div>
              {post.images.map((img) => (
                <div key={img.IMAGE_ID}>
                  <img
                    src={`${BACKEND_ORIGIN}${img.IMAGE_URL}`}
                    alt={img.ORIGINAL_FILENAME || '첨부이미지'}
                    width="240"
                  />
                  <p>{img.ORIGINAL_FILENAME} ({img.FILE_EXTENSION}, {img.FILE_SIZE} bytes)</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {post.tags && post.tags.length > 0 && (
          <p><strong>태그:</strong> {post.tags.map((t) => `#${t.TAG_NAME}`).join(' ')}</p>
        )}

        <div>
          <button type="button" onClick={handleToggleLike}>좋아요 토글 ({post.LIKE_COUNT})</button>{' '}
          <button type="button" onClick={handleToggleSave}>게시물 저장 토글</button>{' '}
          <button type="button" onClick={handleDeletePost}>게시물 삭제</button>
        </div>
      </div>

      <hr />

      <div>
        <h3>댓글 및 1단계 대댓글 ({comments.length}개)</h3>

        <form onSubmit={handleCreateComment}>
          <input
            type="text"
            size="50"
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder="댓글을 입력하세요"
            required
          />{' '}
          <button type="submit">댓글 작성</button>
        </form>

        <ul>
          {comments.map((c) => {
            const isReply = c.PARENT_COMMENT_ID !== null;
            return (
              <li key={c.COMMENT_ID}>
                <div>
                  {isReply && <span>↳ [대댓글] </span>}
                  <strong>{c.USERNAME} (@{c.LOGIN_ID})</strong>: {c.CONTENT}
                </div>
                <div>
                  {!isReply && c.COMMENT_STATUS === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTargetId(replyTargetId === c.COMMENT_ID ? null : c.COMMENT_ID);
                        setReplyInput('');
                      }}
                    >
                      답글
                    </button>
                  )}{' '}
                  {c.COMMENT_STATUS === 'ACTIVE' && (
                    <button type="button" onClick={() => handleDeleteComment(c.COMMENT_ID)}>
                      삭제
                    </button>
                  )}
                </div>

                {replyTargetId === c.COMMENT_ID && (
                  <form onSubmit={(e) => handleCreateReply(e, c.COMMENT_ID)}>
                    <input
                      type="text"
                      size="40"
                      value={replyInput}
                      onChange={(e) => setReplyInput(e.target.value)}
                      placeholder="1단계 대댓글 입력"
                      required
                    />{' '}
                    <button type="submit">대댓글 등록</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default PostDetailPage;
