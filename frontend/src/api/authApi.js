//백엔드 /api/auth 엔드포인트와 통신하는 API 함수 모음입니다.

import axiosInstance from './axiosInstance.js';

export const fetchCategories = () => axiosInstance.get('/auth/categories');

export const sendEmailVerification = (email, verificationType = 'SIGNUP') =>
  axiosInstance.post('/auth/email/send', { email, verificationType });

export const verifyEmailCode = (email, code, verificationType = 'SIGNUP') =>
  axiosInstance.post('/auth/email/verify', { email, code, verificationType });

export const signupUser = (payload) => axiosInstance.post('/auth/signup', payload);

export const loginUser = (payload) => axiosInstance.post('/auth/login', payload);

export const fetchMe = () => axiosInstance.get('/auth/me');

export const logoutUser = (refreshToken) => axiosInstance.post('/auth/logout', { refreshToken });

export const resetPassword = (payload) => axiosInstance.post('/auth/password-reset', payload);

