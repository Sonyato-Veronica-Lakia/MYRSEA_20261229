//비로그인 이메일 인증 기반 비밀번호 재설정 화면

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  sendEmailVerification,
  verifyEmailCode,
  resetPassword,
} from '../../api/authApi.js';

function PasswordResetPage() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleSendCode = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await sendEmailVerification(email, 'PASSWORD_RESET');
      const devCode = res.data.data?.devCode;
      setStatusMessage(devCode ? `${res.data.message} (개발용 인증번호: ${devCode})` : res.data.message);
      if (devCode) setCode(devCode);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '인증번호 발송 실패');
    }
  };

  const handleVerifyCode = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await verifyEmailCode(email, code, 'PASSWORD_RESET');
      setIsVerified(true);
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '인증번호 검증 실패');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await resetPassword({ email, newPassword });
      alert(res.data.message);
      navigate('/login');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '비밀번호 재설정 실패');
    }
  };

  return (
    <div>
      <h2>[AUTH] 비로그인 비밀번호 재설정 (최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label>가입한 이메일: </label>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setIsVerified(false);
            }}
            required
          />{' '}
          <button type="button" onClick={handleSendCode}>인증번호 발송</button>
        </div>

        <div>
          <label>인증번호: </label>
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} />{' '}
          <button type="button" onClick={handleVerifyCode} disabled={isVerified}>
            {isVerified ? '인증완료' : '인증확인'}
          </button>
        </div>

        <div>
          <label>새 비밀번호 (8자 이상): </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit">비밀번호 재설정 실행</button>
      </form>
    </div>
  );
}

export default PasswordResetPage;
