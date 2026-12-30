// 활성 장르 조회, 작품 등록, 작품 목록 조회, 작품 상세 조회, 작품 평가 등록/수정

import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const VALID_WORK_TYPES = new Set(['ANIMATION', 'COMIC', 'MOVIE', 'DRAMA', 'GAME']);

/**
 * 1. 활성 아카이브 장르 목록 조회
 * GET /api/archive/genres
 */
export async function getArchiveGenres(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT GENRE_ID, GENRE_NAME, GENRE_DESCRIPTION
       FROM MYR_ARCHIVE_GENRES
       WHERE IS_ACTIVE = 'Y'
       ORDER BY GENRE_NAME ASC`
    );

    sendSuccess(res, {
      message: '아카이브 장르 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 아카이브 작품 등록 (유형별 상세 테이블 1:1 일치 + 최초 생성 이력 기록)
 * POST /api/archive/works
 */
export async function createArchiveWork(req, res, next) {
  try {
    const workTitle = req.body.workTitle?.trim();
    const workTitleOriginal = req.body.workTitleOriginal?.trim() || null;
    const workTitleEn = req.body.workTitleEn?.trim() || null;
    const workType = req.body.workType?.toUpperCase();
    const workDescription = req.body.workDescription?.trim() || null;
    const country = req.body.country?.trim() || null;
    const coverImage = req.body.coverImage?.trim() || null;
    const productionCompany = req.body.productionCompany?.trim() || null;

    const genreIds = Array.isArray(req.body.genreIds)
      ? [...new Set(req.body.genreIds.map(Number).filter(Boolean))]
      : [];
    const typeDetails = req.body.typeDetails || {};

    if (!workTitle) {
      throw new AppError(400, '작품 제목은 필수 입력 항목입니다.');
    }
    if (!VALID_WORK_TYPES.has(workType)) {
      throw new AppError(400, '작품 유형은 ANIMATION, COMIC, MOVIE, DRAMA, GAME 중 하나여야 합니다.');
    }
    if (genreIds.length > 10) {
      throw new AppError(400, '작품당 장르는 최대 10개까지 선택할 수 있습니다.');
    }

    const newWorkId = await withTransaction(async (conn) => {
      // 1) 활성 장르 검증
      if (genreIds.length > 0) {
        const activeGenres = await conn.execute(`SELECT GENRE_ID FROM MYR_ARCHIVE_GENRES WHERE IS_ACTIVE = 'Y'`);
        const validSet = new Set(activeGenres.rows.map((r) => r.GENRE_ID));
        for (const gId of genreIds) {
          if (!validSet.has(gId)) {
            throw new AppError(400, `유효하지 않거나 비활성화된 장르(ID: ${gId})입니다.`);
          }
        }
      }

      // 2) 마스터 작품 INSERT (MYR_ARCHIVE_WORKS_SEQ)
      const workRes = await conn.execute(
        `INSERT INTO MYR_ARCHIVE_WORKS (
           WORK_ID, WORK_TITLE, WORK_TITLE_ORIGINAL, WORK_TITLE_EN,
           WORK_TYPE, WORK_DESCRIPTION, COUNTRY, COVER_IMAGE,
           WORK_STATUS, CREATED_BY, CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_ARCHIVE_WORKS_SEQ.NEXTVAL, :workTitle, :workTitleOriginal, :workTitleEn,
           :workType, :workDescription, :country, :coverImage,
           'ACTIVE', :createdBy, SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING WORK_ID INTO :workId`,
        {
          workTitle,
          workTitleOriginal,
          workTitleEn,
          workType,
          workDescription,
          country,
          coverImage,
          createdBy: req.user.userId,
          workId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      const workId = workRes.outBinds.workId[0];

      // 3) 공통 상세 정보 (제작사 등 입력 시)
      if (productionCompany) {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_WORK_DETAILS (
             DETAIL_ID, WORK_ID, PRODUCTION_COMPANY, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_WORK_DETAILS_SEQ.NEXTVAL, :workId, :productionCompany, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          { workId, productionCompany }
        );
      }

      // 4) 작품 유형별 전용 상세 테이블 1:1 INSERT
      if (workType === 'ANIMATION') {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_ANIMATION_DETAILS (
             ANIMATION_DETAIL_ID, WORK_ID, BROADCAST_START_DATE, BROADCAST_END_DATE,
             SEASON_NUMBER, EPISODE_COUNT, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_ANIMATION_DETAILS_SEQ.NEXTVAL, :workId,
             TO_DATE(:startDate, 'YYYY-MM-DD'), TO_DATE(:endDate, 'YYYY-MM-DD'),
             :seasonNumber, :episodeCount, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          {
            workId,
            startDate: typeDetails.broadcastStartDate || null,
            endDate: typeDetails.broadcastEndDate || null,
            seasonNumber: typeDetails.seasonNumber ? Number(typeDetails.seasonNumber) : null,
            episodeCount: typeDetails.episodeCount ? Number(typeDetails.episodeCount) : null,
          }
        );
      } else if (workType === 'COMIC') {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_COMIC_DETAILS (
             COMIC_DETAIL_ID, WORK_ID, PUBLISHER, SERIALIZATION_START_DATE, SERIALIZATION_END_DATE,
             VOLUME_COUNT, CHAPTER_COUNT, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_COMIC_DETAILS_SEQ.NEXTVAL, :workId, :publisher,
             TO_DATE(:startDate, 'YYYY-MM-DD'), TO_DATE(:endDate, 'YYYY-MM-DD'),
             :volumeCount, :chapterCount, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          {
            workId,
            publisher: typeDetails.publisher?.trim() || null,
            startDate: typeDetails.serializationStartDate || null,
            endDate: typeDetails.serializationEndDate || null,
            volumeCount: typeDetails.volumeCount ? Number(typeDetails.volumeCount) : null,
            chapterCount: typeDetails.chapterCount ? Number(typeDetails.chapterCount) : null,
          }
        );
      } else if (workType === 'MOVIE') {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_MOVIE_DETAILS (
             MOVIE_DETAIL_ID, WORK_ID, RELEASE_DATE, RUNNING_TIME, DISTRIBUTOR, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_MOVIE_DETAILS_SEQ.NEXTVAL, :workId,
             TO_DATE(:releaseDate, 'YYYY-MM-DD'), :runningTime, :distributor, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          {
            workId,
            releaseDate: typeDetails.releaseDate || null,
            runningTime: typeDetails.runningTime ? Number(typeDetails.runningTime) : null,
            distributor: typeDetails.distributor?.trim() || null,
          }
        );
      } else if (workType === 'DRAMA') {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_DRAMA_DETAILS (
             DRAMA_DETAIL_ID, WORK_ID, BROADCAST_START_DATE, BROADCAST_END_DATE,
             EPISODE_COUNT, BROADCAST_CHANNEL, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_DRAMA_DETAILS_SEQ.NEXTVAL, :workId,
             TO_DATE(:startDate, 'YYYY-MM-DD'), TO_DATE(:endDate, 'YYYY-MM-DD'),
             :episodeCount, :broadcastChannel, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          {
            workId,
            startDate: typeDetails.broadcastStartDate || null,
            endDate: typeDetails.broadcastEndDate || null,
            episodeCount: typeDetails.episodeCount ? Number(typeDetails.episodeCount) : null,
            broadcastChannel: typeDetails.broadcastChannel?.trim() || null,
          }
        );
      } else if (workType === 'GAME') {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_GAME_DETAILS (
             GAME_DETAIL_ID, WORK_ID, DEVELOPER, PUBLISHER, GAME_RELEASE_DATE, PLATFORM, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_GAME_DETAILS_SEQ.NEXTVAL, :workId, :developer, :publisher,
             TO_DATE(:gameReleaseDate, 'YYYY-MM-DD'), :platform, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          {
            workId,
            developer: typeDetails.developer?.trim() || null,
            publisher: typeDetails.publisher?.trim() || null,
            gameReleaseDate: typeDetails.gameReleaseDate || null,
            platform: typeDetails.platform?.trim() || null,
          }
        );
      }

      // 5) 장르 매핑 INSERT
      for (const genreId of genreIds) {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_WORK_GENRES (WORK_ID, GENRE_ID, CREATED_AT)
           VALUES (:workId, :genreId, SYSTIMESTAMP)`,
          { workId, genreId }
        );
      }

      // 6) 최초 생성 이력 기록 (MYR_ARCHIVE_EDIT_HISTORY)
      const afterSnapshot = JSON.stringify({
        workTitle,
        workTitleOriginal,
        workTitleEn,
        workType,
        country,
        productionCompany,
        typeDetails,
      });

      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_EDIT_HISTORY (
           HISTORY_ID, TARGET_TYPE, TARGET_ID, CHANGED_BY, CHANGE_TYPE,
           BEFORE_DATA, AFTER_DATA, CHANGE_REASON, CHANGED_AT
         ) VALUES (
           MYR_ARCHIVE_EDIT_HISTORY_SEQ.NEXTVAL, 'WORK', :workId, :changedBy, 'CREATE',
           NULL, :afterData, '최초 작품 등록', SYSTIMESTAMP
         )`,
        {
          workId,
          changedBy: req.user.userId,
          afterData: afterSnapshot,
        }
      );

      return workId;
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '아카이브 작품이 등록되었습니다.',
      data: { workId: newWorkId },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 아카이브 작품 목록 조회 (유형 필터 및 검색어 지원)
 * GET /api/archive/works
 */
export async function getArchiveWorks(req, res, next) {
  try {
    const workType = req.query.workType?.toUpperCase();
    const keyword = req.query.q?.trim();

    const conditions = [`w.WORK_STATUS = 'ACTIVE'`];
    const binds = {};

    if (workType && VALID_WORK_TYPES.has(workType)) {
      conditions.push(`w.WORK_TYPE = :workType`);
      binds.workType = workType;
    }

        if (keyword) {
      conditions.push(`(
        LOWER(w.WORK_TITLE) LIKE :kw
        OR LOWER(w.WORK_TITLE_ORIGINAL) LIKE :kw
        OR LOWER(w.WORK_TITLE_EN) LIKE :kw
      )`);
      binds.kw = `%${keyword.toLowerCase()}%`;
    }

    const result = await executeQuery(
      `SELECT
         w.WORK_ID, w.WORK_TITLE, w.WORK_TITLE_ORIGINAL, w.WORK_TITLE_EN,
         w.WORK_TYPE, w.COUNTRY, w.COVER_IMAGE, w.CREATED_AT,
         m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME,
         (SELECT COUNT(*) FROM MYR_ARCHIVE_REVIEWS r WHERE r.WORK_ID = w.WORK_ID AND r.REVIEW_STATUS = 'ACTIVE' AND r.REVIEW_TYPE = 'LIKE') AS LIKE_COUNT,
         (SELECT COUNT(*) FROM MYR_ARCHIVE_REVIEWS r WHERE r.WORK_ID = w.WORK_ID AND r.REVIEW_STATUS = 'ACTIVE' AND r.REVIEW_TYPE = 'DISLIKE') AS DISLIKE_COUNT
       FROM MYR_ARCHIVE_WORKS w
       JOIN MYR_MEMBERS m ON w.CREATED_BY = m.MEMBER_ID
       WHERE ${conditions.join(' AND ')}
       ORDER BY w.CREATED_AT DESC`,
      binds
    );

    sendSuccess(res, {
      message: '아카이브 작품 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 아카이브 작품 상세 조회 (유형별 상세 + 장르 + 크레딧 + 평가 목록 포함)
 * GET /api/archive/works/:workId
 */
export async function getArchiveWorkDetail(req, res, next) {
  try {
    const workId = Number(req.params.workId);
    if (!Number.isInteger(workId) || workId <= 0) {
      throw new AppError(400, '올바르지 않은 작품 번호입니다.');
    }

    const workRes = await executeQuery(
      `SELECT
         w.WORK_ID, w.WORK_TITLE, w.WORK_TITLE_ORIGINAL, w.WORK_TITLE_EN,
         w.WORK_TYPE, w.WORK_DESCRIPTION, w.COUNTRY, w.COVER_IMAGE,
         w.WORK_STATUS, w.CREATED_BY, m.LOGIN_ID AS CREATOR_LOGIN_ID, m.USERNAME AS CREATOR_USERNAME,
         w.CREATED_AT, w.UPDATED_AT, wd.PRODUCTION_COMPANY
       FROM MYR_ARCHIVE_WORKS w
       JOIN MYR_MEMBERS m ON w.CREATED_BY = m.MEMBER_ID
       LEFT JOIN MYR_ARCHIVE_WORK_DETAILS wd ON w.WORK_ID = wd.WORK_ID
       WHERE w.WORK_ID = :workId AND w.WORK_STATUS = 'ACTIVE'`,
      { workId }
    );

    if (workRes.rows.length === 0) {
      throw new AppError(404, '존재하지 않거나 숨김·삭제된 작품입니다.');
    }

    const work = toJson(workRes.rows[0]);

    let typeDetailQuery = null;
    if (work.WORK_TYPE === 'ANIMATION') {
      typeDetailQuery = `SELECT * FROM MYR_ARCHIVE_ANIMATION_DETAILS WHERE WORK_ID = :workId`;
    } else if (work.WORK_TYPE === 'COMIC') {
      typeDetailQuery = `SELECT * FROM MYR_ARCHIVE_COMIC_DETAILS WHERE WORK_ID = :workId`;
    } else if (work.WORK_TYPE === 'MOVIE') {
      typeDetailQuery = `SELECT * FROM MYR_ARCHIVE_MOVIE_DETAILS WHERE WORK_ID = :workId`;
    } else if (work.WORK_TYPE === 'DRAMA') {
      typeDetailQuery = `SELECT * FROM MYR_ARCHIVE_DRAMA_DETAILS WHERE WORK_ID = :workId`;
    } else if (work.WORK_TYPE === 'GAME') {
      typeDetailQuery = `SELECT * FROM MYR_ARCHIVE_GAME_DETAILS WHERE WORK_ID = :workId`;
    }

    const [typeDetailRes, genresRes, creditsRes, reviewsRes] = await Promise.all([
      typeDetailQuery ? executeQuery(typeDetailQuery, { workId }) : Promise.resolve({ rows: [] }),
      executeQuery(
        `SELECT g.GENRE_ID, g.GENRE_NAME
         FROM MYR_ARCHIVE_WORK_GENRES wg
         JOIN MYR_ARCHIVE_GENRES g ON wg.GENRE_ID = g.GENRE_ID
         WHERE wg.WORK_ID = :workId`,
        { workId }
      ),
      executeQuery(
        `SELECT c.CREDIT_ID, c.PERSON_ID, p.PERSON_NAME, c.ROLE_ID, r.ROLE_NAME,
                c.CHARACTER_NAME, c.CREDIT_DESCRIPTION, c.CREDIT_ORDER
         FROM MYR_ARCHIVE_CREDITS c
         JOIN MYR_ARCHIVE_PERSONS p ON c.PERSON_ID = p.PERSON_ID
         JOIN MYR_ARCHIVE_PERSON_ROLES r ON c.ROLE_ID = r.ROLE_ID
         WHERE c.WORK_ID = :workId
         ORDER BY c.CREDIT_ORDER ASC NULLS LAST, c.CREDIT_ID ASC`,
        { workId }
      ),
      executeQuery(
        `SELECT rv.REVIEW_ID, rv.MEMBER_ID, m.LOGIN_ID, m.USERNAME, m.MEMBER_STATUS,
                rv.REVIEW_TYPE, rv.REVIEW_REASON, rv.CREATED_AT, rv.UPDATED_AT
         FROM MYR_ARCHIVE_REVIEWS rv
         JOIN MYR_MEMBERS m ON rv.MEMBER_ID = m.MEMBER_ID
         WHERE rv.WORK_ID = :workId AND rv.REVIEW_STATUS = 'ACTIVE'
         ORDER BY rv.CREATED_AT DESC`,
        { workId }
      ),
    ]);

    work.typeDetails = typeDetailRes.rows.length > 0 ? toJson(typeDetailRes.rows[0]) : null;
    work.genres = toJson(genresRes.rows);
    work.credits = toJson(creditsRes.rows);
    work.reviews = toJson(reviewsRes.rows);

    sendSuccess(res, {
      message: '아카이브 작품 상세 조회 성공',
      data: work,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 작품 평가 등록 및 수정 (회원당 작품 1개 평가, LIKE / DISLIKE, 이유 필수)
 * POST /api/archive/works/:workId/reviews
 */
export async function upsertArchiveReview(req, res, next) {
  try {
    const workId = Number(req.params.workId);
    const memberId = req.user.userId;
    const reviewType = req.body.reviewType?.toUpperCase();
    const reviewReason = req.body.reviewReason?.trim();

    if (!Number.isInteger(workId) || workId <= 0) {
      throw new AppError(400, '올바르지 않은 작품 번호입니다.');
    }
    if (!['LIKE', 'DISLIKE'].includes(reviewType)) {
      throw new AppError(400, '평가 유형은 LIKE 또는 DISLIKE여야 합니다.');
    }
    if (!reviewReason || reviewReason.length === 0) {
      throw new AppError(400, '작품 평가 시 평가 이유는 필수 입력 항목입니다.');
    }
    if (reviewReason.length > 500) {
      throw new AppError(400, '평가 이유는 최대 500자까지 작성할 수 있습니다.');
    }

    const actionType = await withTransaction(async (conn) => {
      const workCheck = await conn.execute(
        `SELECT WORK_ID FROM MYR_ARCHIVE_WORKS WHERE WORK_ID = :workId AND WORK_STATUS = 'ACTIVE'`,
        { workId }
      );
      if (workCheck.rows.length === 0) {
        throw new AppError(404, '존재하지 않거나 평가할 수 없는 작품입니다.');
      }

      const existRes = await conn.execute(
        `SELECT REVIEW_ID, REVIEW_STATUS FROM MYR_ARCHIVE_REVIEWS
         WHERE WORK_ID = :workId AND MEMBER_ID = :memberId`,
        { workId, memberId }
      );

      if (existRes.rows.length > 0) {
        if (existRes.rows[0].REVIEW_STATUS === 'HIDDEN') {
          throw new AppError(403, '관리자에 의해 숨김 처리된 평가는 수정할 수 없습니다.');
        }
        await conn.execute(
          `UPDATE MYR_ARCHIVE_REVIEWS
           SET REVIEW_TYPE = :reviewType,
               REVIEW_REASON = :reviewReason,
               UPDATED_AT = SYSTIMESTAMP
           WHERE REVIEW_ID = :reviewId`,
          {
            reviewType,
            reviewReason,
            reviewId: existRes.rows[0].REVIEW_ID,
          }
        );
        return 'UPDATED';
      }

      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_REVIEWS (
           REVIEW_ID, WORK_ID, MEMBER_ID, REVIEW_TYPE, REVIEW_REASON,
           REVIEW_STATUS, CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_ARCHIVE_REVIEWS_SEQ.NEXTVAL, :workId, :memberId, :reviewType, :reviewReason,
           'ACTIVE', SYSTIMESTAMP, SYSTIMESTAMP
         )`,
        { workId, memberId, reviewType, reviewReason }
      );
      return 'CREATED';
    });

    sendSuccess(res, {
      statusCode: actionType === 'CREATED' ? 201 : 200,
      message: actionType === 'CREATED' ? '작품 평가가 등록되었습니다.' : '작품 평가가 수정되었습니다.',
      data: { workId, reviewType },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 6. 아카이브 작품 논리 삭제 (최초 등록자 또는 관리자 전용)
 * DELETE /api/archive/works/:workId
 */
export async function deleteArchiveWork(req, res, next) {
  try {
    const workId = Number(req.params.workId);
    if (!Number.isInteger(workId) || workId <= 0) {
      throw new AppError(400, '올바르지 않은 작품 번호입니다.');
    }

    await withTransaction(async (conn) => {
      const checkRes = await conn.execute(
        `SELECT CREATED_BY, WORK_STATUS FROM MYR_ARCHIVE_WORKS WHERE WORK_ID = :workId`,
        { workId }
      );
      if (checkRes.rows.length === 0 || checkRes.rows[0].WORK_STATUS === 'DELETED') {
        throw new AppError(404, '이미 삭제되었거나 존재하지 않는 작품입니다.');
      }

      if (checkRes.rows[0].CREATED_BY !== req.user.userId && req.user.role !== 'ADMIN') {
        throw new AppError(403, '작품을 삭제할 권한이 없습니다.');
      }

      await conn.execute(
        `UPDATE MYR_ARCHIVE_WORKS
         SET WORK_STATUS = 'DELETED', DELETED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP
         WHERE WORK_ID = :workId`,
        { workId }
      );
    });

    sendSuccess(res, {
      message: '아카이브 작품이 삭제(논리 삭제)되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 7. 아카이브 작품 직접 수정 (공통 정보 + 유형별 전용 상세 + 변경 이력 자동 기록)
 * PATCH /api/archive/works/:workId
 */
export async function updateArchiveWork(req, res, next) {
  try {
    const workId = Number(req.params.workId);
    if (!Number.isInteger(workId) || workId <= 0) {
      throw new AppError(400, '올바르지 않은 작품 번호입니다.');
    }

    const workTitle = req.body.workTitle?.trim();
    const workTitleOriginal = req.body.workTitleOriginal?.trim() || null;
    const workTitleEn = req.body.workTitleEn?.trim() || null;
    const workDescription = req.body.workDescription ?? null;
    const country = req.body.country?.trim() || null;
    const productionCompany = req.body.productionCompany?.trim() || null;
    const typeDetails = req.body.typeDetails || {};
    const changeReason = req.body.changeReason?.trim() || '작성자/관리자 직접 수정';

    if (!workTitle) {
      throw new AppError(400, '작품 제목은 필수 입력 항목입니다.');
    }

    await withTransaction(async (conn) => {
      const checkRes = await conn.execute(
        `SELECT WORK_TITLE, WORK_TITLE_ORIGINAL, WORK_TITLE_EN, WORK_TYPE, COUNTRY, WORK_STATUS, CREATED_BY
         FROM MYR_ARCHIVE_WORKS
         WHERE WORK_ID = :workId`,
        { workId }
      );

      if (checkRes.rows.length === 0 || checkRes.rows[0].WORK_STATUS === 'DELETED') {
        throw new AppError(404, '존재하지 않거나 삭제된 작품입니다.');
      }

      const current = checkRes.rows[0];
      if (current.CREATED_BY !== req.user.userId && req.user.role !== 'ADMIN') {
        throw new AppError(403, '최초 등록자 또는 관리자만 작품을 직접 수정할 수 있습니다.');
      }

      const workType = current.WORK_TYPE;
      const beforeSnapshot = JSON.stringify({
        workTitle: current.WORK_TITLE,
        workTitleOriginal: current.WORK_TITLE_ORIGINAL,
        workTitleEn: current.WORK_TITLE_EN,
        country: current.COUNTRY,
      });

      const afterSnapshot = JSON.stringify({
        workTitle,
        workTitleOriginal,
        workTitleEn,
        country,
        productionCompany,
        typeDetails,
      });

      // 1) 마스터 작품 UPDATE
      await conn.execute(
        `UPDATE MYR_ARCHIVE_WORKS
         SET WORK_TITLE = :workTitle,
             WORK_TITLE_ORIGINAL = :workTitleOriginal,
             WORK_TITLE_EN = :workTitleEn,
             WORK_DESCRIPTION = :workDescription,
             COUNTRY = :country,
             UPDATED_AT = SYSTIMESTAMP
         WHERE WORK_ID = :workId`,
        {
          workTitle,
          workTitleOriginal,
          workTitleEn,
          workDescription,
          country,
          workId,
        }
      );

      // 2) 공통 상세(제작사) UPSERT
      const detailCheck = await conn.execute(
        `SELECT DETAIL_ID FROM MYR_ARCHIVE_WORK_DETAILS WHERE WORK_ID = :workId`,
        { workId }
      );
      if (detailCheck.rows.length > 0) {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_WORK_DETAILS
           SET PRODUCTION_COMPANY = :productionCompany, UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          { productionCompany, workId }
        );
      } else if (productionCompany) {
        await conn.execute(
          `INSERT INTO MYR_ARCHIVE_WORK_DETAILS (
             DETAIL_ID, WORK_ID, PRODUCTION_COMPANY, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_ARCHIVE_WORK_DETAILS_SEQ.NEXTVAL, :workId, :productionCompany, SYSTIMESTAMP, SYSTIMESTAMP
           )`,
          { workId, productionCompany }
        );
      }

      // 3) 유형별 전용 상세 테이블 UPDATE
      if (workType === 'ANIMATION') {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_ANIMATION_DETAILS
           SET BROADCAST_START_DATE = TO_DATE(:startDate, 'YYYY-MM-DD'),
               BROADCAST_END_DATE = TO_DATE(:endDate, 'YYYY-MM-DD'),
               SEASON_NUMBER = :seasonNumber,
               EPISODE_COUNT = :episodeCount,
               UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          {
            startDate: typeDetails.broadcastStartDate || null,
            endDate: typeDetails.broadcastEndDate || null,
            seasonNumber: typeDetails.seasonNumber ? Number(typeDetails.seasonNumber) : null,
            episodeCount: typeDetails.episodeCount ? Number(typeDetails.episodeCount) : null,
            workId,
          }
        );
      } else if (workType === 'COMIC') {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_COMIC_DETAILS
           SET PUBLISHER = :publisher,
               SERIALIZATION_START_DATE = TO_DATE(:startDate, 'YYYY-MM-DD'),
               SERIALIZATION_END_DATE = TO_DATE(:endDate, 'YYYY-MM-DD'),
               VOLUME_COUNT = :volumeCount,
               CHAPTER_COUNT = :chapterCount,
               UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          {
            publisher: typeDetails.publisher?.trim() || null,
            startDate: typeDetails.serializationStartDate || null,
            endDate: typeDetails.serializationEndDate || null,
            volumeCount: typeDetails.volumeCount ? Number(typeDetails.volumeCount) : null,
            chapterCount: typeDetails.chapterCount ? Number(typeDetails.chapterCount) : null,
            workId,
          }
        );
      } else if (workType === 'MOVIE') {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_MOVIE_DETAILS
           SET RELEASE_DATE = TO_DATE(:releaseDate, 'YYYY-MM-DD'),
               RUNNING_TIME = :runningTime,
               DISTRIBUTOR = :distributor,
               UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          {
            releaseDate: typeDetails.releaseDate || null,
            runningTime: typeDetails.runningTime ? Number(typeDetails.runningTime) : null,
            distributor: typeDetails.distributor?.trim() || null,
            workId,
          }
        );
      } else if (workType === 'DRAMA') {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_DRAMA_DETAILS
           SET BROADCAST_START_DATE = TO_DATE(:startDate, 'YYYY-MM-DD'),
               BROADCAST_END_DATE = TO_DATE(:endDate, 'YYYY-MM-DD'),
               EPISODE_COUNT = :episodeCount,
               BROADCAST_CHANNEL = :broadcastChannel,
               UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          {
            startDate: typeDetails.broadcastStartDate || null,
            endDate: typeDetails.broadcastEndDate || null,
            episodeCount: typeDetails.episodeCount ? Number(typeDetails.episodeCount) : null,
            broadcastChannel: typeDetails.broadcastChannel?.trim() || null,
            workId,
          }
        );
      } else if (workType === 'GAME') {
        await conn.execute(
          `UPDATE MYR_ARCHIVE_GAME_DETAILS
           SET DEVELOPER = :developer,
               PUBLISHER = :publisher,
               GAME_RELEASE_DATE = TO_DATE(:gameReleaseDate, 'YYYY-MM-DD'),
               PLATFORM = :platform,
               UPDATED_AT = SYSTIMESTAMP
           WHERE WORK_ID = :workId`,
          {
            developer: typeDetails.developer?.trim() || null,
            publisher: typeDetails.publisher?.trim() || null,
            gameReleaseDate: typeDetails.gameReleaseDate || null,
            platform: typeDetails.platform?.trim() || null,
            workId,
          }
        );
      }

      // 4) 변경 이력 영구 기록
      await conn.execute(
        `INSERT INTO MYR_ARCHIVE_EDIT_HISTORY (
           HISTORY_ID, TARGET_TYPE, TARGET_ID, CHANGED_BY, CHANGE_TYPE,
           BEFORE_DATA, AFTER_DATA, CHANGE_REASON, CHANGED_AT
         ) VALUES (
           MYR_ARCHIVE_EDIT_HISTORY_SEQ.NEXTVAL, 'WORK', :workId, :changedBy, 'UPDATE',
           :beforeData, :afterData, :changeReason, SYSTIMESTAMP
         )`,
        {
          workId,
          changedBy: req.user.userId,
          beforeData: beforeSnapshot,
          afterData: afterSnapshot,
          changeReason,
        }
      );
    });

    sendSuccess(res, {
      message: '아카이브 작품이 수정되었습니다.',
      data: { workId },
    });
  } catch (err) {
    next(err);
  }
}
