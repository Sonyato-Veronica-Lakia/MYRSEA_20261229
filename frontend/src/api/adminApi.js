//관리자 신고 및 제재 API 호출 모듈

import axiosInstance from './axiosInstance.js';

export const fetchAdminReports = (params = {}) =>
  axiosInstance.get('/admin/reports', { params });

export const processAdminReport = (reportId, payload) =>
  axiosInstance.patch(`/admin/reports/${reportId}`, payload);

export const fetchAdminSanctions = () =>
  axiosInstance.get('/admin/sanctions');

export const createAdminSanction = (payload) =>
  axiosInstance.post('/admin/sanctions', payload);

export const releaseAdminSanction = (sanctionId, payload) =>
  axiosInstance.patch(`/admin/sanctions/${sanctionId}/release`, payload);

export const issueArchiveWarning = (payload) =>
  axiosInstance.post('/admin/archive/warnings', payload);
