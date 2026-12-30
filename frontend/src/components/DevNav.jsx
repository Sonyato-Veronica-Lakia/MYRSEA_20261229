//개발 및 API 테스트 단계에서 주소창에 매번 타이핑하지 않고 
//클릭만으로 라우트 이동과 백엔드 연결 상태를 테스트하기 위한 임시 내비게이션입니다.

import { Link } from 'react-router-dom';

function DevNav() {
  return (
    <nav>
      <div>
        <strong>[개발 테스트용 이동 메뉴]</strong>
      </div>
      <div>
        <span>공통: </span>
        <Link to="/login">로그인</Link> |{' '}
        <Link to="/signup">회원가입</Link> |{' '}
        <Link to="/settings/profile">프로필설정</Link> |{' '}
        <Link to="/admin/reports">관리자(신고)</Link>
      </div>
      <div>
        <span>MYRSEA(SNS): </span>
        <Link to="/">HOME</Link> |{' '}
        <Link to="/discover">DISCOVER</Link> |{' '}
        <Link to="/topics">TOPICS</Link> |{' '}
        <Link to="/search">SEARCH</Link> |{' '}
        <Link to="/notifications">NOTIFICATIONS</Link> |{' '}
        <Link to="/saved">SAVED</Link> |{' '}
        <Link to="/posts/new">글작성</Link> |{' '}
        <Link to="/posts/1">글상세(1)</Link> |{' '}
        <Link to="/profile/testuser">프로필(testuser)</Link>
      </div>
      <div>
        <span>MYЯSEA(아카이브 - 직접경로 테스트): </span>
        <Link to="/archive">아카이브메인</Link> |{' '}
        <Link to="/archive/works">작품목록</Link> |{' '}
        <Link to="/archive/works/new">작품등록</Link> |{' '}
        <Link to="/archive/works/1">작품상세(1)</Link> |{' '}
        <Link to="/archive/persons">인물목록</Link> |{' '}
        <Link to="/archive/series">시리즈목록</Link> |{' '}
        <Link to="/archive/edit-requests">수정제안</Link>
      </div>
      <hr />
    </nav>
  );
}

export default DevNav;

