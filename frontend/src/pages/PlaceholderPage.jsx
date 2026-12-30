//실제 기능 페이지들을 하나씩 구현하기 전까지 모든 라우트가 정상 연결되었는지, 
//동적 파라미터(:postId, :workId 등)가 잘 넘어오는지 확인하는 임시 화면입니다.


import { useLocation, useParams } from 'react-router-dom';

function PlaceholderPage({ title, domain }) {
  const location = useLocation();
  const params = useParams();

  return (
    <div>
      <h2>[{domain}] {title}</h2>
      <p>현재 경로: {location.pathname}</p>
      {Object.keys(params).length > 0 && (
        <p>URL 파라미터: {JSON.stringify(params)}</p>
      )}
      <p>상태: 라우팅 연결 확인 완료 (기능 구현 대기)</p>
    </div>
  );
}

export default PlaceholderPage;
