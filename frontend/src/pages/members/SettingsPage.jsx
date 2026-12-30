//프로필·관심사·외부 링크 수정 + 비밀번호 변경 + 회원 탈퇴 테스트 화면

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchCategories } from '../../api/authApi.js';
import {
  fetchMySettings,
  updateMyProfile,
  changeMyPassword,
  withdrawMyAccount,
} from '../../api/memberApi.js';

function SettingsPage() {
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [publicEmail, setPublicEmail] = useState('');
  const [isPublicEmail, setIsPublicEmail] = useState(false);

  const [allCategories, setAllCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [profileLinks, setProfileLinks] = useState([]);

  // 비밀번호 변경 상태
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // 회원 탈퇴 상태
  const [withdrawPassword, setWithdrawPassword] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    Promise.all([fetchMySettings(), fetchCategories()])
      .then(([settingsRes, catRes]) => {
        const { member, interests, profileLinks: links } = settingsRes.data.data;
        setUsername(member.USERNAME || '');
        setBio(member.BIO || '');
        setPublicEmail(member.PUBLIC_EMAIL || '');
        setIsPublicEmail(member.IS_PUBLIC_EMAIL === 'Y');
        setSelectedCategories((interests || []).map((i) => i.CATEGORY_ID));
        setProfileLinks(
          (links || []).map((l) => ({
            linkType: l.LINK_TYPE || 'WEBSITE',
            linkUrl: l.LINK_URL || '',
            displayName: l.DISPLAY_NAME || '',
          }))
        );
        setAllCategories(catRes.data.data || []);
      })
      .catch((err) => {
        setErrorMessage(err.response?.data?.message || '설정 정보 조회 실패 (로그인 상태를 확인하세요)');
      });
  }, []);

  const handleToggleCategory = (catId) => {
    setSelectedCategories((prev) => {
      if (prev.includes(catId)) return prev.filter((id) => id !== catId);
      if (prev.length >= 5) {
        setErrorMessage('관심 카테고리는 최대 5개까지 선택할 수 있습니다.');
        return prev;
      }
      return [...prev, catId];
    });
  };

  const handleAddLink = () => {
    if (profileLinks.length >= 5) return;
    setProfileLinks([...profileLinks, { linkType: 'WEBSITE', linkUrl: '', displayName: '' }]);
  };

  const handleLinkChange = (idx, key, val) => {
    setProfileLinks((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [key]: val } : item))
    );
  };

  const handleRemoveLink = (idx) => {
    setProfileLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await updateMyProfile({
        username,
        bio,
        publicEmail,
        isPublicEmail,
        interestCategoryIds: selectedCategories,
        profileLinks,
      });
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '프로필 저장 실패');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await changeMyPassword({ currentPassword, newPassword });
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      alert(res.data.message);
      navigate('/login');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '비밀번호 변경 실패');
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    if (!window.confirm('정말 탈퇴하시겠습니까? 계정 정보는 파기되지만 아카이브 기여·평가 기록은 보존됩니다.')) {
      return;
    }
    setErrorMessage('');
    try {
      const res = await withdrawMyAccount(withdrawPassword);
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      alert(res.data.message);
      navigate('/');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '회원 탈퇴 실패');
    }
  };

  return (
    <div>
      <h2>[SETTINGS] 프로필 및 계정 보안 설정 (기능 테스트용 최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSaveProfile}>
        <h3>1. 프로필 및 관심사 · 외부 링크 수정</h3>
        <div>
          <label>닉네임 (2~50자): </label>
          <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div>
          <label>소개글 (최대 500자): </label>
          <br />
          <textarea rows="3" cols="50" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <div>
          <label>공개 연락 이메일 (가입 이메일과 분리): </label>
          <input type="email" value={publicEmail} onChange={(e) => setPublicEmail(e.target.value)} />{' '}
          <label>
            <input
              type="checkbox"
              checked={isPublicEmail}
              onChange={(e) => setIsPublicEmail(e.target.checked)}
            />
            프로필에 공개
          </label>
        </div>

        {allCategories.length > 0 && (
          <div>
            <p>관심 카테고리 (최대 5개):</p>
            {allCategories.map((c) => (
              <label key={c.CATEGORY_ID}>
                <input
                  type="checkbox"
                  checked={selectedCategories.includes(c.CATEGORY_ID)}
                  onChange={() => handleToggleCategory(c.CATEGORY_ID)}
                />
                {c.CATEGORY_NAME}{' '}
              </label>
            ))}
          </div>
        )}

        <div>
          <p>
            외부 프로필 링크 (최대 5개){' '}
            <button type="button" onClick={handleAddLink} disabled={profileLinks.length >= 5}>
              + 링크 추가
            </button>
          </p>
          {profileLinks.map((link, idx) => (
            <div key={idx}>
              <input
                type="text"
                placeholder="유형 (예: GITHUB, X)"
                value={link.linkType}
                onChange={(e) => handleLinkChange(idx, 'linkType', e.target.value)}
              />{' '}
              <input
                type="text"
                placeholder="표시 이름"
                value={link.displayName}
                onChange={(e) => handleLinkChange(idx, 'displayName', e.target.value)}
              />{' '}
              <input
                type="url"
                placeholder="https://..."
                value={link.linkUrl}
                onChange={(e) => handleLinkChange(idx, 'linkUrl', e.target.value)}
                required
              />{' '}
              <button type="button" onClick={() => handleRemoveLink(idx)}>삭제</button>
            </div>
          ))}
        </div>

        <button type="submit">프로필 설정 저장</button>
      </form>

      <hr />

      <form onSubmit={handleChangePassword}>
        <h3>2. 비밀번호 변경 (변경 시 기존 로그인 세션 전체 만료)</h3>
        <div>
          <label>현재 비밀번호: </label>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
        </div>
        <div>
          <label>새 비밀번호 (8자 이상): </label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
        </div>
        <button type="submit">비밀번호 변경</button>
      </form>

      <hr />

      <form onSubmit={handleWithdraw}>
        <h3>3. 회원 탈퇴 (비식별화 처리, 아카이브 기록 보존)</h3>
        <div>
          <label>비밀번호 확인: </label>
          <input type="password" value={withdrawPassword} onChange={(e) => setWithdrawPassword(e.target.value)} required />
        </div>
        <button type="submit">회원 탈퇴 실행</button>
      </form>
    </div>
  );
}

export default SettingsPage;
