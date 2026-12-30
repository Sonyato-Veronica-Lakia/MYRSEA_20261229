//모든 API 요청의 기본 URL을 통일하고, 
//추후 로그인 시 발급받는 JWT Access Token을 요청 헤더(Authorization: Bearer ...)에
//자동으로 포함시키는 공통 통신 모듈입니다.

import axios from 'axios';

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default axiosInstance;
