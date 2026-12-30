//백엔드 /api/posts 및 /api/posts/:postId/comments와 통신합니다.

import axiosInstance from './axiosInstance.js';

export const fetchPosts = (params = {}) => {
  const queryParams = typeof params === 'string' ? { sort: params } : params;
  return axiosInstance.get('/posts', { params: queryParams });
};

export const searchAll = (q) =>
  axiosInstance.get('/posts/search', { params: { q } });

export const fetchPostDetail = (postId) =>
  axiosInstance.get(`/posts/${postId}`);

export const createPost = (formData) =>
  axiosInstance.post('/posts', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const deletePost = (postId) =>
  axiosInstance.delete(`/posts/${postId}`);

export const togglePostLike = (postId) =>
  axiosInstance.post(`/posts/${postId}/like`);

export const togglePostSave = (postId) =>
  axiosInstance.post(`/posts/${postId}/save`);

export const fetchSavedPosts = () =>
  axiosInstance.get('/posts/saved/me');

export const fetchComments = (postId) =>
  axiosInstance.get(`/posts/${postId}/comments`);

export const createComment = (postId, payload) =>
  axiosInstance.post(`/posts/${postId}/comments`, payload);

export const deleteComment = (postId, commentId) =>
  axiosInstance.delete(`/posts/${postId}/comments/${commentId}`);

export const updatePost = (postId, formData) =>
  axiosInstance.patch(`/posts/${postId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const updateComment = (postId, commentId, payload) =>
  axiosInstance.patch(`/posts/${postId}/comments/${commentId}`, payload);
