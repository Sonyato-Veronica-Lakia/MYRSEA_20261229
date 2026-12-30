//추후 이스터에그 발견 상태 및 서버 측 아카이브 진입 권한을 검증할 보호 컴포넌트입니다. 
//현재는 초기 기능 테스트를 위해 통과시키도록 구성했습니다.

import { Outlet } from 'react-router-dom';

function ArchiveGuard() {
  // TODO: 추후 이스터에그 발견 여부 및 서버 측 MYЯSEA 진입 상태 검증 로직 연결
  return <Outlet />;
}

export default ArchiveGuard;
