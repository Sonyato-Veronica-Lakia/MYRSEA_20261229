import 'dotenv/config';
import app from './app.js';
import { initializeDB, closeDB } from './config/db.js';

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // 1) OracleDB Connection Pool 먼저 초기화
    await initializeDB();

    // 2) Express HTTP 서버 시작
    const server = app.listen(PORT, () => {
      console.log(`==================================================`);
      console.log(`MYRSEA Backend Server running on http://localhost:${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`==================================================`);
    });

    // 프로세스 종료 시 DB Pool 안전 정리
    const gracefulShutdown = async () => {
      console.log('\nShutting down server...');
      server.close(async () => {
        await closeDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', gracefulShutdown);
    process.on('SIGTERM', gracefulShutdown);
  } catch (err) {
    console.error('[Startup Error] 서버 시작 실패:', err);
    process.exit(1);
  }
}

startServer();
