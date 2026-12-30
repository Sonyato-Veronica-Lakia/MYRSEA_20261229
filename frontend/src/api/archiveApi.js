//백엔드 /api/archive 엔드포인트와 통신하는 전체 API 함수 모음입니다.

import axiosInstance from './axiosInstance.js';

export const fetchArchiveGenres = () => axiosInstance.get('/archive/genres');

export const fetchArchiveWorks = (params = {}) =>
  axiosInstance.get('/archive/works', { params });

export const fetchArchiveWorkDetail = (workId) =>
  axiosInstance.get(`/archive/works/${workId}`);

export const createArchiveWork = (payload) =>
  axiosInstance.post('/archive/works', payload);

export const uploadArchiveInlineImage = (file) => {
  const formData = new FormData();
  formData.append('image', file);
  return axiosInstance.post('/archive/upload-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const addWorkCredit = (workId, payload) =>
  axiosInstance.post(`/archive/works/${workId}/credits`, payload);

export const upsertArchiveReview = (workId, payload) =>
  axiosInstance.post(`/archive/works/${workId}/reviews`, payload);

export const fetchArchivePersons = (params = {}) =>
  axiosInstance.get('/archive/persons', { params });

export const createArchivePerson = (payload) =>
  axiosInstance.post('/archive/persons', payload);

export const fetchArchiveSeries = () =>
  axiosInstance.get('/archive/series');

export const fetchArchiveSeriesDetail = (seriesId) =>
  axiosInstance.get(`/archive/series/${seriesId}`);

export const createArchiveSeries = (payload) =>
  axiosInstance.post('/archive/series', payload);

export const addWorkToSeries = (seriesId, payload) =>
  axiosInstance.post(`/archive/series/${seriesId}/works`, payload);

export const fetchEditRequests = (params = {}) =>
  axiosInstance.get('/archive/edit-requests', { params });

export const createEditRequest = (payload) =>
  axiosInstance.post('/archive/edit-requests', payload);

export const authorReviewEditRequest = (editRequestId, payload) =>
  axiosInstance.patch(`/archive/edit-requests/${editRequestId}/author-review`, payload);

export const adminReviewEditRequest = (editRequestId, payload) =>
  axiosInstance.patch(`/archive/edit-requests/${editRequestId}/admin-review`, payload);

export const unlockHiddenArchive = (triggerKey) =>
  axiosInstance.post('/archive/unlock', { triggerKey });

export const verifyArchiveAccess = () => {
  const archiveToken = sessionStorage.getItem('archiveAccessToken') || '';
  return axiosInstance.get('/archive/verify-access', {
    headers: { 'x-archive-token': archiveToken },
  });
};

export const fetchArchivePersonDetail = (personId) =>
  axiosInstance.get(`/archive/persons/${personId}`);

export const fetchEditHistory = (targetType, targetId) =>
  axiosInstance.get(`/archive/history/${targetType}/${targetId}`);

export const deleteArchiveWork = (workId) =>
  axiosInstance.delete(`/archive/works/${workId}`);

export const updateArchiveWork = (workId, payload) =>
  axiosInstance.patch(`/archive/works/${workId}`, payload);
