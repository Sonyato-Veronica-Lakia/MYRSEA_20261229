//백엔드 /api/notifications 및 /api/reports와 통신합니다.

import axiosInstance from './axiosInstance.js';

export const fetchNotifications = () =>
  axiosInstance.get('/notifications');

export const fetchUnreadCount = () =>
  axiosInstance.get('/notifications/unread-count');

export const markNotificationRead = (notificationId) =>
  axiosInstance.patch(`/notifications/${notificationId}/read`);

export const markAllNotificationsRead = () =>
  axiosInstance.patch('/notifications/read-all');

export const submitReport = (payload) =>
  axiosInstance.post('/reports', payload);

export const fetchMyReports = () =>
  axiosInstance.get('/reports/me');
