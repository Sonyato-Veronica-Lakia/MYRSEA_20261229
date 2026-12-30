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
import NotificationsPage from '../pages/notifications/NotificationsPage.jsx';
import ArchiveWorksPage from '../pages/archive/ArchiveWorksPage.jsx';
import ArchiveWorkCreatePage from '../pages/archive/ArchiveWorkCreatePage.jsx';
import ArchiveWorkDetailPage from '../pages/archive/ArchiveWorkDetailPage.jsx';
import ArchivePersonsPage from '../pages/archive/ArchivePersonsPage.jsx';
import ArchiveSeriesPage from '../pages/archive/ArchiveSeriesPage.jsx';
import ArchiveEditRequestsPage from '../pages/archive/ArchiveEditRequestsPage.jsx';
import AdminDashboardPage from '../pages/admin/AdminDashboardPage.jsx';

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
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/saved" element={<SavedPostsPage />} />
        <Route path="/posts/new" element={<PostCreatePage />} />
        <Route path="/posts/:postId" element={<PostDetailPage />} />
        <Route path="/profile/:loginId" element={<ProfilePage />} />

        {/* 3. MYЯSEA — 히든 아카이브 (ArchiveGuard로 진입 보호) */}
        <Route path="/archive" element={<ArchiveGuard />}>
          <Route index element={<ArchiveWorksPage />} />
          <Route path="works" element={<ArchiveWorksPage />} />
          <Route path="works/new" element={<ArchiveWorkCreatePage />} />
          <Route path="works/:workId" element={<ArchiveWorkDetailPage />} />
          <Route path="persons" element={<ArchivePersonsPage />} />
          <Route path="persons/:personId" element={<PlaceholderPage domain="MYЯSEA" title="인물 상세" />} />
          <Route path="series" element={<ArchiveSeriesPage />} />
          <Route path="series/:seriesId" element={<PlaceholderPage domain="MYЯSEA" title="시리즈 상세" />} />
          <Route path="edit-requests" element={<ArchiveEditRequestsPage />} />
        </Route>

        {/* 4. 관리자 영역 */}
        <Route path="/admin/reports" element={<AdminDashboardPage />} />
        <Route path="/admin/sanctions" element={<AdminDashboardPage />} />
        <Route path="/admin/archive-reviews" element={<AdminDashboardPage />} />

        {/* 5. 잘못된 경로 처리 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default AppRouter;
