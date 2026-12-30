//통합 API 라우터(/api)와 공통 404/전역 에러 핸들러를 연결합니다.

import express from 'express';
import cors from 'cors';
import path from 'path';
import { executeQuery } from './config/db.js';
import { toJson } from './utils/dbHelper.js';
import { sendSuccess } from './utils/response.js';
import { notFoundHandler, globalErrorHandler } from './middlewares/errorHandler.js';
import apiRoutes from './routes/index.js';

const app = express();

// 공통 미들웨어 설정
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 업로드된 이미지 정적 서빙
app.use('/uploads', express.static(path.resolve('uploads')));

// 서버 기본 작동 확인용 Health Check
app.get('/api/health', (req, res) => {
  sendSuccess(res, {
    message: 'MYRSEA Express server is running.',
    data: { timestamp: new Date().toISOString() },
  });
});

// Oracle DB 실제 연결 및 MYR_ 스키마 검증용 Health Check
app.get('/api/health/db', async (req, res, next) => {
  try {
    const infoResult = await executeQuery(
      `SELECT 
         USER AS CURRENT_USER,
         SYS_CONTEXT('USERENV', 'CON_NAME') AS CONTAINER_NAME,
         SYSTIMESTAMP AS DB_TIME
       FROM DUAL`
    );

    const tableCountResult = await executeQuery(
      `SELECT COUNT(*) AS TABLE_COUNT
       FROM USER_TABLES
       WHERE TABLE_NAME LIKE :prefix`,
      { prefix: 'MYR_%' }
    );

    const dbInfo = toJson(infoResult.rows[0]);
    const tableCount = tableCountResult.rows[0]?.TABLE_COUNT ?? 0;

    sendSuccess(res, {
      message: 'Oracle DB connected successfully.',
      data: {
        ...dbInfo,
        myrTableCount: tableCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 도메인별 통합 API 라우터 연결
app.use('/api', apiRoutes);

// 공통 404 및 전역 에러 핸들러
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
