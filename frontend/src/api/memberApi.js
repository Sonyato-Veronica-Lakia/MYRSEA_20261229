import axiosInstance from './axiosInstance.js';

export const fetchMemberProfile = (loginId) =>
  axiosInstance.get(`/members/${loginId}`);

export const toggleFollowMember = (loginId) =>
  axiosInstance.post(`/members/${loginId}/follow`);

export const toggleBlockMember = (loginId) =>
  axiosInstance.post(`/members/${loginId}/block`);

export const fetchMySettings = () =>
  axiosInstance.get('/members/me/settings');

export const updateMyProfile = (payload) =>
  axiosInstance.patch('/members/me/profile', payload);

export const changeMyPassword = (payload) =>
  axiosInstance.patch('/members/me/password', payload);

export const withdrawMyAccount = (password) =>
  axiosInstance.delete('/members/me', { data: { password } });
