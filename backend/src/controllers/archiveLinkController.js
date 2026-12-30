//역할 목록, 크레딧 연결, 시리즈-작품 연결, 이스터에그 진입 해금 및 서버 검증

import jwt from 'jsonwebtoken';
import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const EASTER_EGG_SECRET_KEY = process.env.ARCHIVE_EASTER_EGG_KEY || 'MYRSEA_MIRROR_WORLD_2026';

/**
 * 1. 활성 인물 역할 마스터 목록 조회
 * GET /api/archive/roles
 */
export async function getPersonRoles(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT ROLE_ID, ROLE_NAME, ROLE_DESCRIPTION
       FROM MYR_ARCHIVE_PERSON_ROLES
       WHERE IS_ACTIVE = 'Y'
       ORDER BY ROLE_NAME ASC`
    );

    sendSuccess(res, {
      message: '인물 역할 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 작품-인물-역할 크레딧 연결 (역할명이 없으면 마스터 자동 등록 후 매핑)
 * POST /api/archive/works/:workId/credits
 */
export async function addWorkCredit(req, res, next) {
  try {
    const workId = Number(req.params.workId);
    const personId = Number(req.body.personId);
    const roleName = req.body.roleName?.trim();
    const characterName = req.body.characterName?.trim() || null;
    const creditDescription = req.body.creditDescription?.trim() || null;
    const creditOrder = req.body.creditOrder ? Number(req.body.creditOrder) : null;

    if (!Number.isInteger(workId) || workId <= 0 || !Number.isInteger(personId) || personId <= 0) {
      throw new AppError(400, '유효한 작품 번호와 인물 번호가 필요합니다.');
    }
    if (!roleName) {
      throw new AppError(400, '역할명(예: 주연, 감독, 작가, 성우)은 필수 입력 항목입니다.');
    }

    const creditId = await withTransaction(async (conn) => {
      // 1) 작품 및 인물 활성 확인
      const [workRes, personRes] = await Promise.all([
        conn.execute(`SELECT WORK_ID FROM MYR_ARCHIVE_WORKS WHERE WORK_ID = :workId AND WORK_STATUS = 'ACTIVE'`, { workId }),
        conn.execute(`SELECT PERSON_ID FROM MYR_ARCHIVE_PERSONS WHERE PERSON_ID = :personId AND PERSON_STATUS = 'ACTIVE'`, { personId }),
      ]);

      if (workRes.rows.length === 0) throw new AppError(404, '존재하지 않는 작품입니다.');
      if (personRes.rows.length === 0) throw new AppError(404, '존재하지 않는 인물입니다.');

      // 2) 역할 마스터 조회 또는 신규 생성
      const roleCheck = await conn.execute(
        `SELECT ROLE_ID, IS_ACTIVE FROM MYR_ARCHIVE_PERSON_ROLES WHERE LOWER(TRIM(ROLE_NAME)) = LOWER(:roleName)`,
        { roleName }
      );

      let roleId;
      if (roleCheck.rows.length > 0) {
        if (roleCheck.rows[0].IS_ACTIVE !== 'Y') {
          throw new AppError(400, '비활성화된 역할입니다.');
        }
        roleId = roleCheck.rows[0].ROLE_ID;
      } else {
        const insertRole = await conn.execute(
          `INSERT INTO MYR_ARCHIVE_PERSON_ROLES (ROLE_ID, ROLE_NAME, IS_ACTIVE, CREATED_AT, UPDATED_AT)
           VALUES (MYR_ARCHIVE_PERSON_ROLES_SEQ.NEXTVAL, :roleName, 'Y', SYSTIMESTAMP, SYSTIMESTAMP)
           RETURNING ROLE_ID INTO :newRoleId`,
          {
            roleName: roleName.slice(0, 100),
            newRoleId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          }
        );
        roleId = insertRole.outBinds.newRoleId[0];
      }

      // 3) MYR_ARCHIVE_PERSON_ROLE_MAP 매핑 보장 (복합 FK 부모)
      const mapCheck = await conn.execute(
        `SELECT 1 FROM MYR_ARCHIVE_PERSON_ROLE_MAP WHERE PERSON_ID = :personId AND ROLE_ID = :roleId`,
        { personId, roleId }
      );
      if (mapCheck.rows.length === 0) {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_PERSON_ROLE_MAP (PERSON_ID, ROLE_ID, CREATED_AT)
           VALUES (:personId, :roleId, SYSTIMESTAMP)`,
          { personId, roleId }
        );
      }

      // 4) MYR_ARCHIVE_CREDITS 등록
      const insertCredit = await conn.execute(
        `INSERT INTO MYR_ARCHIVE_CREDITS (
           CREDIT_ID, WORK_ID, PERSON_ID, ROLE_ID, CHARACTER_NAME, CREDIT_DESCRIPTION, CREDIT_ORDER, CREATED_AT
         ) VALUES (
           MYR_ARCHIVE_CREDITS_SEQ.NEXTVAL, :workId, :personId, :roleId, :characterName, :creditDescription, :creditOrder, SYSTIMESTAMP
         )
         RETURNING CREDIT_ID INTO :newCreditId`,
        {
          workId,
          personId,
          roleId,
          characterName,
          creditDescription,
          creditOrder,
          newCreditId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      return insertCredit.outBinds.newCreditId[0];
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '작품 크레딧이 연결되었습니다.',
      data: { creditId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 시리즈에 작품 연결
 * POST /api/archive/series/:seriesId/works
 */
export async function addWorkToSeries(req, res, next) {
  try {
    const seriesId = Number(req.params.seriesId);
    const workId = Number(req.body.workId);
    const seriesOrder = Number(req.body.seriesOrder);
    const relationType = req.body.relationType?.toUpperCase() || null;

    if (!Number.isInteger(seriesId) || seriesId <= 0 || !Number.isInteger(workId) || workId <= 0) {
      throw new AppError(400, '유효한 시리즈 번호와 작품 번호가 필요합니다.');
    }
    if (!Number.isInteger(seriesOrder) || seriesOrder < 1) {
      throw new AppError(400, '시리즈 순서는 1 이상의 정수여야 합니다.');
    }

    await withTransaction(async (conn) => {
      const [sRes, wRes] = await Promise.all([
        conn.execute(`SELECT SERIES_ID FROM MYR_ARCHIVE_SERIES WHERE SERIES_ID = :seriesId AND SERIES_STATUS = 'ACTIVE'`, { seriesId }),
        conn.execute(`SELECT WORK_ID FROM MYR_ARCHIVE_WORKS WHERE WORK_ID = :workId AND WORK_STATUS = 'ACTIVE'`, { workId }),
      ]);

      if (sRes.rows.length === 0) throw new AppError(404, '존재하지 않는 시리즈입니다.');
      if (wRes.rows.length === 0) throw new AppError(404, '존재하지 않는 작품입니다.');

      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_SERIES_WORKS (SERIES_ID, WORK_ID, SERIES_ORDER, RELATION_TYPE, CREATED_AT)
         VALUES (:seriesId, :workId, :seriesOrder, :relationType, SYSTIMESTAMP)`,
        { seriesId, workId, seriesOrder, relationType }
      );
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '시리즈에 작품이 연결되었습니다.',
      data: { seriesId, workId, seriesOrder },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. MYЯSEA 히든 아카이브 이스터에그 진입 해금 토큰 발급 및 접근 로그 기록
 * POST /api/archive/unlock
 */
export async function unlockHiddenArchive(req, res, next) {
  try {
    const triggerKey = req.body.triggerKey?.trim();
    const memberId = req.user?.userId || null;
    const ipAddress = (req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '127.0.0.1').trim();
    const userAgent = (req.headers['user-agent'] || '').slice(0, 1000);

    if (triggerKey !== EASTER_EGG_SECRET_KEY) {
      await executeQuery(
        `INSERT INTO MYR_ARCHIVE_ACCESS_LOGS (
           ACCESS_LOG_ID, MEMBER_ID, ACCESS_TYPE, TARGET_TYPE, IP_ADDRESS, USER_AGENT, ACCESS_RESULT, CREATED_AT
         ) VALUES (
           MYR_ARCHIVE_ACCESS_LOGS_SEQ.NEXTVAL, :memberId, 'EASTER_EGG_UNLOCK', 'MAIN', :ipAddress, :userAgent, 'DENIED', SYSTIMESTAMP
         )`,
        { memberId, ipAddress, userAgent },
        { autoCommit: true }
      );
      throw new AppError(403, '히든 아카이브 진입 조건이 일치하지 않습니다.', 'INVALID_EASTER_EGG');
    }

    const archiveAccessToken = jwt.sign(
      { scope: 'MYRSEA_HIDDEN_ARCHIVE', memberId },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '6h' }
    );

    await executeQuery(
      `INSERT INTO MYR_ARCHIVE_ACCESS_LOGS (
         ACCESS_LOG_ID, MEMBER_ID, ACCESS_TYPE, TARGET_TYPE, IP_ADDRESS, USER_AGENT, ACCESS_RESULT, CREATED_AT
       ) VALUES (
         MYR_ARCHIVE_ACCESS_LOGS_SEQ.NEXTVAL, :memberId, 'EASTER_EGG_UNLOCK', 'MAIN', :ipAddress, :userAgent, 'GRANTED', SYSTIMESTAMP
       )`,
      { memberId, ipAddress, userAgent },
      { autoCommit: true }
    );

    sendSuccess(res, {
      message: 'MYЯSEA 히든 아카이브 진입 권한이 활성화되었습니다.',
      data: { archiveAccessToken },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 서버 측 MYЯSEA 아카이브 진입 상태 검증
 * GET /api/archive/verify-access
 */
export async function verifyArchiveAccess(req, res, next) {
  try {
    const token = req.headers['x-archive-token'];
    if (!token) {
      return sendSuccess(res, {
        message: '진입 토큰이 없습니다.',
        data: { unlocked: false },
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const unlocked = decoded?.scope === 'MYRSEA_HIDDEN_ARCHIVE';

    sendSuccess(res, {
      message: unlocked ? '유효한 아카이브 진입 상태입니다.' : '유효하지 않은 진입 상태입니다.',
      data: { unlocked },
    });
  } catch {
    sendSuccess(res, {
      message: '만료되었거나 유효하지 않은 아카이브 진입 토큰입니다.',
      data: { unlocked: false },
    });
  }
}
