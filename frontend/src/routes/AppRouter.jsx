//MYRSEA(일반 SNS), MYЯSEA(히든 아카이브), 공통 인증, 관리자 라우트를 체계적으로 정의합니다.

import { Routes, Route, Navigate } from 'react-router-dom';
import DevNav from '../components/DevNav.jsx';
import ArchiveGuard from '../components/ArchiveGuard.jsx';
import PlaceholderPage from '../pages/PlaceholderPage.jsx';
import SignupPage from '../pages/auth/SignupPage.jsx';
import LoginPage from '../pages/auth/LoginPage.jsx';
import PostFeedPage from '../pages/posts/PostFeedPage.jsx';
import PostCreatePage from '../pages/posts/PostCreatePage.jsx';
import PostDetailPage from '../pages/posts/PostDetailPage.jsx';
import SavedPostsPage from '../pages/posts/SavedPostsPage.jsx';
import ProfilePage from '../pages/members/ProfilePage.jsx';

function AppRouter() {
  return (
    <>
      <DevNav />
      <Routes>
        {/* 1. 공통 인증 및 설정 */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/password-reset" element={<PlaceholderPage domain="AUTH" title="비밀번호 재설정" />} />
        <Route path="/settings/profile" element={<PlaceholderPage domain="SETTINGS" title="프로필 설정" />} />
        <Route path="/settings/security" element={<PlaceholderPage domain="SETTINGS" title="보안 및 계정 관리" />} />

        {/* 2. MYRSEA — 일반 SNS */}
        <Route path="/" element={<PostFeedPage />} />
        <Route path="/discover" element={<PlaceholderPage domain="MYRSEA" title="DISCOVER (탐색)" />} />
        <Route path="/topics" element={<PlaceholderPage domain="MYRSEA" title="TOPICS (카테고리별 피드)" />} />
        <Route path="/search" element={<PlaceholderPage domain="MYRSEA" title="SEARCH (통합 검색)" />} />
        <Route path="/notifications" element={<PlaceholderPage domain="MYRSEA" title="NOTIFICATIONS (통합 알림)" />} />
        <Route path="/saved" element={<SavedPostsPage />} />
        <Route path="/posts/new" element={<PostCreatePage />} />
        <Route path="/posts/:postId" element={<PostDetailPage />} />
        <Route path="/profile/:loginId" element={<ProfilePage />} />

        {/* 3. MYЯSEA — 히든 아카이브 (ArchiveGuard로 진입 보호) */}
        <Route path="/archive" element={<ArchiveGuard />}>
          <Route index element={<PlaceholderPage domain="MYЯSEA" title="아카이브 메인" />} />
          <Route path="works" element={<PlaceholderPage domain="MYЯSEA" title="작품 목록" />} />
          <Route path="works/new" element={<PlaceholderPage domain="MYЯSEA" title="작품 등록" />} />
          <Route path="works/:workId" element={<PlaceholderPage domain="MYЯSEA" title="작품 상세" />} />
          <Route path="persons" element={<PlaceholderPage domain="MYЯSEA" title="인물 목록" />} />
          <Route path="persons/:personId" element={<PlaceholderPage domain="MYЯSEA" title="인물 상세" />} />
          <Route path="series" element={<PlaceholderPage domain="MYЯSEA" title="시리즈 목록" />} />
          <Route path="series/:seriesId" element={<PlaceholderPage domain="MYЯSEA" title="시리즈 상세" />} />
          <Route path="edit-requests" element={<PlaceholderPage domain="MYЯSEA" title="정보 수정 제안 목록/검토" />} />
        </Route>

        {/* 4. 관리자 영역 */}
        <Route path="/admin/reports" element={<PlaceholderPage domain="ADMIN" title="신고 관리" />} />
        <Route path="/admin/sanctions" element={<PlaceholderPage domain="ADMIN" title="회원 제재 관리" />} />
        <Route path="/admin/archive-reviews" element={<PlaceholderPage domain="ADMIN" title="아카이브 최종 검토 및 경고" />} />

        {/* 5. 잘못된 경로 처리 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default AppRouter;
