//회원 프로필 정보, 팔로워/팔로잉 통계, 팔로우/언팔로우 토글, 차단/해제 토글, 작성 게시물 목록 테스트 화면입니다.


import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  fetchMemberProfile,
  toggleFollowMember,
  toggleBlockMember,
} from '../../api/memberApi.js';

function ProfilePage() {
  const { loginId } = useParams();
  const [data, setData] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadProfile = () => {
    setErrorMessage('');
    fetchMemberProfile(loginId)
      .then((res) => setData(res.data.data))
      .catch((err) => setErrorMessage(err.response?.data?.message || '프로필 조회 실패'));
  };

  useEffect(() => {
    loadProfile();
  }, [loginId]);

  const handleFollow = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await toggleFollowMember(loginId);
      setStatusMessage(res.data.message);
      loadProfile();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '팔로우 처리 실패');
    }
  };

  const handleBlock = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await toggleBlockMember(loginId);
      setStatusMessage(res.data.message);
      loadProfile();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '차단 처리 실패');
    }
  };

  if (errorMessage && !data) {
    return (
      <div>
        <h2>[MYRSEA] 회원 프로필</h2>
        <p><strong>[오류]</strong> {errorMessage}</p>
      </div>
    );
  }

  if (!data) return <p>불러오는 중...</p>;

  const { profile, stats, relation, posts } = data;

  return (
    <div>
      <h2>[MYRSEA] {profile.USERNAME} (@{profile.LOGIN_ID}) 프로필</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <div>
        <p><strong>소개:</strong> {profile.BIO || '(소개글 없음)'}</p>
        <p><strong>공개 이메일:</strong> {profile.PUBLIC_EMAIL || '(비공개)'}</p>
        <p>
          <strong>게시물:</strong> {stats.postCount} |{' '}
          <strong>팔로워:</strong> {stats.followerCount} |{' '}
          <strong>팔로잉:</strong> {stats.followingCount}
        </p>

        {!relation.isMe && (
          <div>
            <button type="button" onClick={handleFollow}>
              {relation.isFollowing ? '언팔로우' : '팔로우'}
            </button>{' '}
            <button type="button" onClick={handleBlock}>
              {relation.isBlocked ? '차단 해제' : '회원 차단'}
            </button>
          </div>
        )}
      </div>

      <hr />

      <h3>작성한 게시물 ({posts.length}개)</h3>
      {posts.length === 0 ? (
        <p>작성한 게시물이 없습니다.</p>
      ) : (
        <ul>
          {posts.map((p) => (
            <li key={p.POST_ID}>
              <Link to={`/posts/${p.POST_ID}`}>
                [{p.POST_TYPE}] {p.TITLE || `(제목 없음 #${p.POST_ID})`}
              </Link>{' '}
              (좋아요 {p.LIKE_COUNT} / 댓글 {p.COMMENT_COUNT})
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ProfilePage;
