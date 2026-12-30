//회원 프로필 조회, 팔로우 토글, 차단 토글 API를 호출합니다.

import axiosInstance from './axiosInstance.js';

export const fetchMemberProfile = (loginId) =>
  axiosInstance.get(`/members/${loginId}`);

export const toggleFollowMember = (loginId) =>
  axiosInstance.post(`/members/${loginId}/follow`);

export const toggleBlockMember = (loginId) =>
  axiosInstance.post(`/members/${loginId}/block`);
