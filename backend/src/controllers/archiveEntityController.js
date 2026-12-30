//아카이브 인물(MYR_ARCHIVE_PERSONS), 시리즈(MYR_ARCHIVE_SERIES), 
//시리즈 소속 작품 연결(MYR_ARCHIVE_SERIES_WORKS)의 등록 및 상세 조회를 처리합니다. 
//(등록 시 MYR_ARCHIVE_EDIT_HISTORY에 최초 생성 CREATE 이력 자동 기록)

import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

/**
 * 1. 아카이브 인물 등록
 * POST /api/archive/persons
 */
export async function createArchivePerson(req, res, next) {
  try {
    const personName = req.body.personName?.trim();
    const personNameOriginal = req.body.personNameOriginal?.trim() || null;
    const personNameEn = req.body.personNameEn?.trim() || null;
    const personDescription = req.body.personDescription?.trim() || null;
    const birthDate = req.body.birthDate || null;
    const deathDate = req.body.deathDate || null;
    const nationality = req.body.nationality?.trim() || null;
    const profileImage = req.body.profileImage?.trim() || null;

    if (!personName) {
      throw new AppError(400, '인물 이름은 필수 입력 항목입니다.');
    }

    const newPersonId = await withTransaction(async (conn) => {
      const insertRes = await conn.execute(
        `INSERT INTO MYR_ARCHIVE_PERSONS (
           PERSON_ID, PERSON_NAME, PERSON_NAME_ORIGINAL, PERSON_NAME_EN,
           PERSON_DESCRIPTION, BIRTH_DATE, DEATH_DATE, NATIONALITY, PROFILE_IMAGE,
           PERSON_STATUS, CREATED_BY, CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_ARCHIVE_PERSONS_SEQ.NEXTVAL, :personName, :personNameOriginal, :personNameEn,
           :personDescription, TO_DATE(:birthDate, 'YYYY-MM-DD'), TO_DATE(:deathDate, 'YYYY-MM-DD'),
           :nationality, :profileImage, 'ACTIVE', :createdBy, SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING PERSON_ID INTO :personId`,
        {
          personName,
          personNameOriginal,
          personNameEn,
          personDescription,
          birthDate,
          deathDate,
          nationality,
          profileImage,
          createdBy: req.user.userId,
          personId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      const personId = insertRes.outBinds.personId[0];

      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_EDIT_HISTORY (
           HISTORY_ID, TARGET_TYPE, TARGET_ID, CHANGED_BY, CHANGE_TYPE,
           BEFORE_DATA, AFTER_DATA, CHANGE_REASON, CHANGED_AT
         ) VALUES (
           MYR_ARCHIVE_EDIT_HISTORY_SEQ.NEXTVAL, 'PERSON', :personId, :changedBy, 'CREATE',
           NULL, :afterData, '최초 인물 등록', SYSTIMESTAMP
         )`,
        {
          personId,
          changedBy: req.user.userId,
          afterData: JSON.stringify({ personName, personNameOriginal, personNameEn, nationality }),
        }
      );

      return personId;
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '아카이브 인물이 등록되었습니다.',
      data: { personId: newPersonId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 아카이브 인물 목록 조회
 * GET /api/archive/persons
 */
export async function getArchivePersons(req, res, next) {
  try {
    const keyword = req.query.q?.trim();
    const conditions = [`p.PERSON_STATUS = 'ACTIVE'`];
    const binds = {};

    if (keyword) {
      conditions.push(`(
        LOWER(p.PERSON_NAME) LIKE :kw
        OR LOWER(p.PERSON_NAME_ORIGINAL) LIKE :kw
        OR LOWER(p.PERSON_NAME_EN) LIKE :kw
      )`);
      binds.kw = `%${keyword.toLowerCase()}%`;
    }

    const result = await executeQuery(
      `SELECT p.PERSON_ID, p.PERSON_NAME, p.PERSON_NAME_ORIGINAL, p.PERSON_NAME_EN,
              p.NATIONALITY, p.BIRTH_DATE, p.CREATED_AT,
              m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME
       FROM MYR_ARCHIVE_PERSONS p
       JOIN MYR_MEMBERS m ON p.CREATED_BY = m.MEMBER_ID
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.CREATED_AT DESC`,
      binds
    );

    sendSuccess(res, {
      message: '아카이브 인물 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 아카이브 인물 상세 조회 (참여 작품 크레딧 포함)
 * GET /api/archive/persons/:personId
 */
export async function getArchivePersonDetail(req, res, next) {
  try {
    const personId = Number(req.params.personId);
    if (!Number.isInteger(personId) || personId <= 0) {
      throw new AppError(400, '올바르지 않은 인물 번호입니다.');
    }

    const personRes = await executeQuery(
      `SELECT p.*, m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME
       FROM MYR_ARCHIVE_PERSONS p
       JOIN MYR_MEMBERS m ON p.CREATED_BY = m.MEMBER_ID
       WHERE p.PERSON_ID = :personId AND p.PERSON_STATUS = 'ACTIVE'`,
      { personId }
    );

    if (personRes.rows.length === 0) {
      throw new AppError(404, '존재하지 않거나 삭제된 인물입니다.');
    }

    const creditsRes = await executeQuery(
      `SELECT c.CREDIT_ID, c.WORK_ID, w.WORK_TITLE, w.WORK_TYPE,
              r.ROLE_ID, r.ROLE_NAME, c.CHARACTER_NAME
       FROM MYR_ARCHIVE_CREDITS c
       JOIN MYR_ARCHIVE_WORKS w ON c.WORK_ID = w.WORK_ID
       JOIN MYR_ARCHIVE_PERSON_ROLES r ON c.ROLE_ID = r.ROLE_ID
       WHERE c.PERSON_ID = :personId AND w.WORK_STATUS = 'ACTIVE'
       ORDER BY w.CREATED_AT DESC`,
      { personId }
    );

    const person = toJson(personRes.rows[0]);
    person.credits = toJson(creditsRes.rows);

    sendSuccess(res, {
      message: '아카이브 인물 상세 조회 성공',
      data: person,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 아카이브 시리즈 등록
 * POST /api/archive/series
 */
export async function createArchiveSeries(req, res, next) {
  try {
    const seriesName = req.body.seriesName?.trim();
    const seriesDescription = req.body.seriesDescription?.trim() || null;
    const seriesImage = req.body.seriesImage?.trim() || null;

    if (!seriesName) {
      throw new AppError(400, '시리즈 이름은 필수 입력 항목입니다.');
    }

    const newSeriesId = await withTransaction(async (conn) => {
      const insertRes = await conn.execute(
        `INSERT INTO MYR_ARCHIVE_SERIES (
           SERIES_ID, SERIES_NAME, SERIES_DESCRIPTION, SERIES_IMAGE,
           SERIES_STATUS, CREATED_BY, CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_ARCHIVE_SERIES_SEQ.NEXTVAL, :seriesName, :seriesDescription, :seriesImage,
           'ACTIVE', :createdBy, SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING SERIES_ID INTO :seriesId`,
        {
          seriesName,
          seriesDescription,
          seriesImage,
          createdBy: req.user.userId,
          seriesId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      const seriesId = insertRes.outBinds.seriesId[0];

      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_EDIT_HISTORY (
           HISTORY_ID, TARGET_TYPE, TARGET_ID, CHANGED_BY, CHANGE_TYPE,
           BEFORE_DATA, AFTER_DATA, CHANGE_REASON, CHANGED_AT
         ) VALUES (
           MYR_ARCHIVE_EDIT_HISTORY_SEQ.NEXTVAL, 'SERIES', :seriesId, :changedBy, 'CREATE',
           NULL, :afterData, '최초 시리즈 등록', SYSTIMESTAMP
         )`,
        {
          seriesId,
          changedBy: req.user.userId,
          afterData: JSON.stringify({ seriesName }),
        }
      );

      return seriesId;
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '아카이브 시리즈가 등록되었습니다.',
      data: { seriesId: newSeriesId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 아카이브 시리즈 목록 및 상세 조회
 * GET /api/archive/series & GET /api/archive/series/:seriesId
 */
export async function getArchiveSeriesList(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT s.SERIES_ID, s.SERIES_NAME, s.SERIES_IMAGE, s.CREATED_AT,
              m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME,
              (SELECT COUNT(*) FROM MYR_ARCHIVE_SERIES_WORKS sw WHERE sw.SERIES_ID = s.SERIES_ID) AS WORK_COUNT
       FROM MYR_ARCHIVE_SERIES s
       JOIN MYR_MEMBERS m ON s.CREATED_BY = m.MEMBER_ID
       WHERE s.SERIES_STATUS = 'ACTIVE'
       ORDER BY s.CREATED_AT DESC`
    );

    sendSuccess(res, {
      message: '아카이브 시리즈 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

export async function getArchiveSeriesDetail(req, res, next) {
  try {
    const seriesId = Number(req.params.seriesId);
    if (!Number.isInteger(seriesId) || seriesId <= 0) {
      throw new AppError(400, '올바르지 않은 시리즈 번호입니다.');
    }

    const seriesRes = await executeQuery(
      `SELECT s.*, m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME
       FROM MYR_ARCHIVE_SERIES s
       JOIN MYR_MEMBERS m ON s.CREATED_BY = m.MEMBER_ID
       WHERE s.SERIES_ID = :seriesId AND s.SERIES_STATUS = 'ACTIVE'`,
      { seriesId }
    );

    if (seriesRes.rows.length === 0) {
      throw new AppError(404, '존재하지 않거나 삭제된 시리즈입니다.');
    }

    const worksRes = await executeQuery(
      `SELECT sw.SERIES_ORDER, sw.RELATION_TYPE, w.WORK_ID, w.WORK_TITLE, w.WORK_TYPE
       FROM MYR_ARCHIVE_SERIES_WORKS sw
       JOIN MYR_ARCHIVE_WORKS w ON sw.WORK_ID = w.WORK_ID
       WHERE sw.SERIES_ID = :seriesId AND w.WORK_STATUS = 'ACTIVE'
       ORDER BY sw.SERIES_ORDER ASC`,
      { seriesId }
    );

    const series = toJson(seriesRes.rows[0]);
    series.works = toJson(worksRes.rows);

    sendSuccess(res, {
      message: '아카이브 시리즈 상세 조회 성공',
      data: series,
    });
  } catch (err) {
    next(err);
  }
}

