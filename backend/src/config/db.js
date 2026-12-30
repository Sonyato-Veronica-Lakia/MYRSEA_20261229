import oracledb from 'oracledb';

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.fetchAsString = [oracledb.CLOB];

let pool = null;

/**
 * OracleDB Connection Pool 초기화
 */
export async function initializeDB() {
  if (pool) return pool;

  const dbConfig = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectString: process.env.DB_CONNECT_STRING,
    poolMin: 2,
    poolMax: 10,
    poolIncrement: 1,
    poolTimeout: 60,
  };

  if (!dbConfig.user || !dbConfig.password || !dbConfig.connectString) {
    throw new Error('DB 접속 환경변수(DB_USER, DB_PASSWORD, DB_CONNECT_STRING)가 누락되었습니다.');
  }

  pool = await oracledb.createPool(dbConfig);
  console.log(`[OracleDB] Connection Pool initialized (${dbConfig.user}@${dbConfig.connectString})`);
  return pool;
}

/**
 * Pool에서 Connection 획득
 */
export async function getConnection() {
  if (!pool) {
    await initializeDB();
  }
  return await pool.getConnection();
}

/**
 * 단일 SQL 실행 헬퍼 (자동 Connection 획득 및 반환, autoCommit 지원)
 */
export async function executeQuery(sql, binds = {}, options = {}) {
  let connection;
  try {
    connection = await getConnection();
    const execOptions = {
      autoCommit: false,
      ...options,
    };
    const result = await connection.execute(sql, binds, execOptions);
    return result;
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('[OracleDB] Connection close error:', closeErr);
      }
    }
  }
}

/**
 * 다중 테이블 변경을 위한 명시적 트랜잭션 헬퍼
 */
export async function withTransaction(callback) {
  let connection;
  try {
    connection = await getConnection();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('[OracleDB] Rollback error:', rollbackErr);
      }
    }
    throw err;
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('[OracleDB] Connection close error:', closeErr);
      }
    }
  }
}

/**
 * 서버 종료 시 Connection Pool 정리
 */
export async function closeDB() {
  if (pool) {
    try {
      await pool.close(5);
      pool = null;
      console.log('[OracleDB] Connection Pool closed.');
    } catch (err) {
      console.error('[OracleDB] Pool close error:', err);
    }
  }
}
