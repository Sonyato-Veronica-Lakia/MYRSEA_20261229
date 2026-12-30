//백엔드 /api/archive 엔드포인트와 통신하는 전체 API 함수 모음입니다.

import axiosInstance from './axiosInstance.js';

export const fetchArchiveGenres = () => axiosInstance.get('/archive/genres');

export const fetchArchiveWorks = (params = {}) =>
  axiosInstance.get('/archive/works', { params });

export const fetchArchiveWorkDetail = (workId) =>
  axiosInstance.get(`/archive/works/${workId}`);

export const createArchiveWork = (payload) =>
  axiosInstance.post('/archive/works', payload);

export const upsertArchiveReview = (workId, payload) =>
  axiosInstance.post(`/archive/works/${workId}/reviews`, payload);

export const fetchArchivePersons = (params = {}) =>
  axiosInstance.get('/archive/persons', { params });

export const createArchivePerson = (payload) =>
  axiosInstance.post('/archive/persons', payload);

export const fetchArchiveSeries = () =>
  axiosInstance.get('/archive/series');

export const createArchiveSeries = (payload) =>
  axiosInstance.post('/archive/series', payload);

export const fetchEditRequests = (params = {}) =>
  axiosInstance.get('/archive/edit-requests', { params });

export const createEditRequest = (payload) =>
  axiosInstance.post('/archive/edit-requests', payload);

export const authorReviewEditRequest = (editRequestId, payload) =>
  axiosInstance.patch(`/archive/edit-requests/${editRequestId}/author-review`, payload);

export const adminReviewEditRequest = (editRequestId, payload) =>
  axiosInstance.patch(`/archive/edit-requests/${editRequestId}/admin-review`, payload);
