//로그인(JWT 발급 및 localStorage 저장), 
//로그인된 상태에서 내 정보 조회(/api/auth/me 검증), 
//로그아웃(세션 무효화 및 토큰 삭제)을 한 화면에서 즉시 테스트할 수 있습니다.

import { useState } from 'react';
import { jwtDecode } from 'jwt-decode';
import { loginUser, fetchMe, logoutUser } from '../../api/authApi.js';

function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const [meData, setMeData] = useState(null);
  const [decodedPayload, setDecodedPayload] = useState(() => {
    const saved = localStorage.getItem('accessToken');
    if (!saved) return null;
    try {
      return jwtDecode(saved);
    } catch {
      return null;
    }
  });

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await loginUser({ identifier, password, rememberMe });
      const { accessToken, refreshToken } = res.data.data;

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);

      setDecodedPayload(jwtDecode(accessToken));
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '로그인 실패');
    }
  };

  const handleCheckMe = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetchMe();
      setMeData(res.data.data);
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '내 정보 조회 실패');
    }
  };

  const handleLogout = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const refreshToken = localStorage.getItem('refreshToken');
      await logoutUser(refreshToken);
    } catch {
      // 토큰 만료 시에도 로컬 정리는 수행
    } finally {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      setDecodedPayload(null);
      setMeData(null);
      setStatusMessage('로그아웃 완료 (토큰 삭제 및 DB 세션 무효화)');
    }
  };

  return (
    <div>
      <h2>[AUTH] 로그인 및 세션/토큰 테스트 (최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleLogin}>
        <div>
          <label>아이디 또는 이메일: </label>
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
        </div>
        <div>
          <label>비밀번호: </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <label>
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            로그인 유지
          </label>
        </div>
        <div>
          <button type="submit">로그인</button>
        </div>
      </form>

      <hr />

      <div>
        <h3>현재 인증 상태 확인</h3>
        <p>JWT 디코딩 결과: {decodedPayload ? JSON.stringify(decodedPayload) : '비로그인 상태'}</p>
        <button type="button" onClick={handleCheckMe}>
          DB 내 정보 조회 (/api/auth/me)
        </button>{' '}
        <button type="button" onClick={handleLogout}>
          로그아웃
        </button>

        {meData && (
          <pre>{JSON.stringify(meData, null, 2)}</pre>
        )}
      </div>
    </div>
  );
}

export default LoginPage;
