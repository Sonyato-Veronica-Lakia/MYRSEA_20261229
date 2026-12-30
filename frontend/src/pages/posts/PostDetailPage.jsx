//게시물 상세 내용, 첨부 이미지(/uploads/...), 카테고리/태그, 게시물 삭제, 
//그리고 댓글 및 1단계 대댓글 작성·삭제 기능을 테스트합니다.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fetchPostDetail,
  updatePost,
  deletePost,
  togglePostLike,
  togglePostSave,
  fetchComments,
  createComment,
  updateComment,
  deleteComment,
} from '../../api/postApi.js';

const BACKEND_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/api$/, '');

function PostDetailPage() {
  const { postId } = useParams();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);

  // 게시물 수정 상태
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editLinkUrl, setEditLinkUrl] = useState('');
  const [keepImageIds, setKeepImageIds] = useState([]);
  const [newImages, setNewImages] = useState([]);

  // 댓글 작성·답글·수정 상태
  const [commentInput, setCommentInput] = useState('');
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyInput, setReplyInput] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editCommentContent, setEditCommentContent] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadData = async () => {
    setErrorMessage('');
    try {
      const [postRes, commentsRes] = await Promise.all([
        fetchPostDetail(postId),
        fetchComments(postId),
      ]);
      const p = postRes.data.data;
      setPost(p);
      setEditTitle(p.TITLE || '');
      setEditContent(p.CONTENT || '');
      setEditLinkUrl(p.LINK_URL || '');
      setKeepImageIds((p.images || []).map((img) => img.IMAGE_ID));
      setNewImages([]);
      setComments(commentsRes.data.data || []);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '게시물 조회 실패');
    }
  };

  useEffect(() => {
    loadData();
  }, [postId]);

  const handleToggleKeepImage = (imageId) => {
    setKeepImageIds((prev) =>
      prev.includes(imageId) ? prev.filter((id) => id !== imageId) : [...prev, imageId]
    );
  };

  const handleSavePostEdit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const totalCount = keepImageIds.length + newImages.length;
    if (totalCount > 5) {
      setErrorMessage(`유지 이미지와 새 이미지 합계는 최대 5장까지 가능합니다. (현재 ${totalCount}장)`);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('title', editTitle);
      formData.append('content', editContent);
      if (post.POST_TYPE === 'LINK') formData.append('linkUrl', editLinkUrl);
      formData.append('keepImageIds', JSON.stringify(keepImageIds));

      for (const file of newImages) {
        formData.append('images', file);
      }

      const res = await updatePost(postId, formData);
      setIsEditingPost(false);
      setStatusMessage(res.data.message);
      await loadData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '게시물 수정 실패');
    }
  };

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

  const handleSaveCommentEdit = async (e, commentId) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await updateComment(postId, commentId, { content: editCommentContent });
      setEditingCommentId(null);
      setEditCommentContent('');
      setStatusMessage(res.data.message);
      await loadData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '댓글 수정 실패');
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

  if (!post) return <p>불러오는 중...</p>;

  return (
    <div>
      <h2>[MYRSEA] 게시물 상세 #{post.POST_ID}</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      {isEditingPost ? (
        <form onSubmit={handleSavePostEdit}>
          <h3>게시물 수정</h3>
          <div>
            <label>제목: </label>
            <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>
          <div>
            <label>본문: </label>
            <br />
            <textarea rows="5" cols="50" value={editContent} onChange={(e) => setEditContent(e.target.value)} />
          </div>
          {post.POST_TYPE === 'LINK' && (
            <div>
              <label>링크 URL: </label>
              <input type="url" value={editLinkUrl} onChange={(e) => setEditLinkUrl(e.target.value)} required />
            </div>
          )}

          {post.images && post.images.length > 0 && (
            <div>
              <p><strong>기존 첨부 이미지 관리 (체크 해제 시 삭제):</strong></p>
              {post.images.map((img) => (
                <div key={img.IMAGE_ID}>
                  <label>
                    <input
                      type="checkbox"
                      checked={keepImageIds.includes(img.IMAGE_ID)}
                      onChange={() => handleToggleKeepImage(img.IMAGE_ID)}
                    />
                    유지 (#{img.DISPLAY_ORDER})
                  </label>
                  <br />
                  <img src={`${BACKEND_ORIGIN}${img.IMAGE_URL}`} alt="기존이미지" width="160" />
                </div>
              ))}
            </div>
          )}

          <div>
            <label>새 이미지 추가 첨부 (기존 유지 이미지 포함 총 5장 이하): </label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              multiple
              onChange={(e) => setNewImages(Array.from(e.target.files || []))}
            />
          </div>

          <button type="submit">수정 완료</button>{' '}
          <button type="button" onClick={() => setIsEditingPost(false)}>취소</button>
        </form>
      ) : (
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
            <button type="button" onClick={() => setIsEditingPost(true)}>게시물 수정</button>{' '}
            <button type="button" onClick={handleDeletePost}>게시물 삭제</button>
          </div>
        </div>
      )}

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
            const isEditingThis = editingCommentId === c.COMMENT_ID;

            return (
              <li key={c.COMMENT_ID}>
                {isEditingThis ? (
                  <form onSubmit={(e) => handleSaveCommentEdit(e, c.COMMENT_ID)}>
                    <input
                      type="text"
                      size="40"
                      value={editCommentContent}
                      onChange={(e) => setEditCommentContent(e.target.value)}
                      required
                    />{' '}
                    <button type="submit">저장</button>{' '}
                    <button type="button" onClick={() => setEditingCommentId(null)}>취소</button>
                  </form>
                ) : (
                  <>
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
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.COMMENT_ID);
                              setEditCommentContent(c.CONTENT);
                            }}
                          >
                            수정
                          </button>{' '}
                          <button type="button" onClick={() => handleDeleteComment(c.COMMENT_ID)}>
                            삭제
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}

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