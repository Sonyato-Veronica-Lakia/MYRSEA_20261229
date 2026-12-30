//이메일 인증번호 발송(개발용 인증번호 화면 표시 지원) → 
//인증 확인 → 아이디/닉네임/비밀번호 입력 및 회원가입 → 
//실제 Oracle DB(MYR_MEMBERS) 저장 검증을 수행합니다.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchCategories,
  sendEmailVerification,
  verifyEmailCode,
  signupUser,
} from '../../api/authApi.js';

function SignupPage() {
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [isEmailVerified, setIsEmailVerified] = useState(false);

  const [loginId, setLoginId] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedCategories, setSelectedCategories] = useState([]);

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    fetchCategories()
      .then((res) => setCategories(res.data.data || []))
      .catch(() => setCategories([]));
  }, []);

  const handleSendCode = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await sendEmailVerification(email, 'SIGNUP');
      const devCode = res.data.data?.devCode;
      setStatusMessage(
        devCode
          ? `${res.data.message} (개발용 인증번호: ${devCode})`
          : res.data.message
      );
      if (devCode) setCode(devCode);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '인증번호 발송 실패');
    }
  };

  const handleVerifyCode = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await verifyEmailCode(email, code, 'SIGNUP');
      setIsEmailVerified(true);
      setStatusMessage(res.data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '인증번호 검증 실패');
    }
  };

  const handleToggleCategory = (categoryId) => {
    setSelectedCategories((prev) => {
      if (prev.includes(categoryId)) {
        return prev.filter((id) => id !== categoryId);
      }
      if (prev.length >= 5) {
        setErrorMessage('관심 카테고리는 최대 5개까지 선택할 수 있습니다.');
        return prev;
      }
      return [...prev, categoryId];
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await signupUser({
        email,
        loginId,
        username,
        password,
        interestCategoryIds: selectedCategories,
      });
      setStatusMessage(`${res.data.message} (회원번호: ${res.data.data.memberId})`);
      setTimeout(() => navigate('/login'), 1000);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '회원가입 실패');
    }
  };

  return (
    <div>
      <h2>[AUTH] 회원가입 (기능 테스트용 최소 UI)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label>이메일: </label>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setIsEmailVerified(false);
            }}
            required
          />
          <button type="button" onClick={handleSendCode}>
            인증번호 발송
          </button>
        </div>

        <div>
          <label>인증번호: </label>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6자리 숫자"
          />
          <button type="button" onClick={handleVerifyCode} disabled={isEmailVerified}>
            {isEmailVerified ? '인증완료' : '인증확인'}
          </button>
        </div>

        <div>
          <label>로그인 아이디 (4~30자, 영문/숫자/_): </label>
          <input
            type="text"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            required
          />
        </div>

        <div>
          <label>닉네임 (2~50자): </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>

        <div>
          <label>비밀번호 (8자 이상): </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {categories.length > 0 && (
          <div>
            <p>관심 카테고리 (최대 5개):</p>
            {categories.map((cat) => (
              <label key={cat.CATEGORY_ID}>
                <input
                  type="checkbox"
                  checked={selectedCategories.includes(cat.CATEGORY_ID)}
                  onChange={() => handleToggleCategory(cat.CATEGORY_ID)}
                />
                {cat.CATEGORY_NAME}{' '}
              </label>
            ))}
          </div>
        )}

        <div>
          <button type="submit">회원가입 실행</button>
        </div>
      </form>
    </div>
  );
}

export default SignupPage;
