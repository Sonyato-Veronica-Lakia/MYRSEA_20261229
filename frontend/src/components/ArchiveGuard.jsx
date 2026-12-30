//서버 측 토큰(verifyArchiveAccess)이 유효하면 아카이브 화면을 보여주고, 
//아직 해금되지 않은 상태면 이스터에그 트리거 테스트 화면을 띄웁니다.

import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { unlockHiddenArchive, verifyArchiveAccess } from '../api/archiveApi.js';

function ArchiveGuard() {
  const [checking, setChecking] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [triggerKey, setTriggerKey] = useState('MYRSEA_MIRROR_WORLD_2026');
  const [errorMessage, setErrorMessage] = useState('');

  const checkAccess = () => {
    setChecking(true);
    verifyArchiveAccess()
      .then((res) => setUnlocked(Boolean(res.data.data?.unlocked)))
      .catch(() => setUnlocked(false))
      .finally(() => setChecking(false));
  };

  useEffect(() => {
    checkAccess();
  }, []);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      const res = await unlockHiddenArchive(triggerKey);
      sessionStorage.setItem('archiveAccessToken', res.data.data.archiveAccessToken);
      setUnlocked(true);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '진입 조건 검증 실패');
    }
  };

  if (checking) return <p>MYЯSEA 진입 권한 확인 중...</p>;

  if (!unlocked) {
    return (
      <div>
        <h2>[MYЯSEA] 히든 아카이브 접근 보호 (서버 측 진입 상태 검증)</h2>
        <p>일반 메뉴가 아닌 이스터에그 발견 및 서버 검증을 통과해야 진입할 수 있는 공간입니다.</p>
        {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}
        <form onSubmit={handleUnlock}>
          <label>이스터에그 트리거 키 (개발 테스트용 기본값 입력됨): </label>
          <input
            type="text"
            size="35"
            value={triggerKey}
            onChange={(e) => setTriggerKey(e.target.value)}
            required
          />{' '}
          <button type="submit">히든 아카이브 진입 해금</button>
        </form>
      </div>
    );
  }

  return <Outlet />;
}

export default ArchiveGuard;
