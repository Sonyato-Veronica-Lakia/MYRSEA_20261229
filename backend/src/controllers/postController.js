//게시물 작성(트랜잭션 + 실패 시 업로드 파일 보상 삭제), 
//목록 조회(최신순/인기순, 차단 회원 필터링),
//상세 조회(조회수 증가 + 이미지/카테고리/태그 포함),
//삭제(파일 삭제 로그 연동)를 처리합니다.


import oracledb from 'oracledb';
import path from 'path';
import fs from 'fs';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { removeUploadedFiles } from '../middlewares/uploadMiddleware.js';

function parseArrayField(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return String(raw)
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean);
    }
}

/**
 * 1. 게시물 작성
 * POST /api/posts
 */
export async function createPost(req, res, next) {
    const uploadedFiles = req.files || [];
    try {
        const postType = (req.body.postType || 'TEXT').toUpperCase();
        const title = req.body.title?.trim() || null;
        const content = req.body.content?.trim() || null;
        const linkUrl = req.body.linkUrl?.trim() || null;
        const linkTitle = req.body.linkTitle?.trim() || null;
        const linkDescription = req.body.linkDescription?.trim() || null;
        const linkImage = req.body.linkImage?.trim() || null;

        const categoryIds = [...new Set(parseArrayField(req.body.categoryIds).map(Number).filter(Boolean))];
        const rawTags = [...new Set(parseArrayField(req.body.tags).map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean))];

        if (!['TEXT', 'IMAGE', 'LINK'].includes(postType)) {
            throw new AppError(400, '게시물 유형은 TEXT, IMAGE, LINK 중 하나여야 합니다.');
        }
        if (postType === 'TEXT' && !content) {
            throw new AppError(400, 'TEXT 게시물은 본문 내용이 필수입니다.');
        }
        if (postType === 'IMAGE' && uploadedFiles.length === 0) {
            throw new AppError(400, 'IMAGE 게시물은 최소 1장 이상의 이미지가 필요합니다.');
        }
        if (postType === 'LINK' && !linkUrl) {
            throw new AppError(400, 'LINK 게시물은 링크 URL이 필수입니다.');
        }
        if (categoryIds.length > 5) {
            throw new AppError(400, '게시물당 카테고리는 최대 5개까지 선택할 수 있습니다.');
        }
        if (rawTags.length > 3) {
            throw new AppError(400, '게시물당 태그는 최대 3개까지 등록할 수 있습니다.');
        }

        const newPostId = await withTransaction(async (conn) => {
            // 1) 활성 카테고리 검증
            if (categoryIds.length > 0) {
                const activeCats = await conn.execute(`SELECT CATEGORY_ID FROM MYR_CATEGORIES WHERE IS_ACTIVE = 'Y'`);
                const validSet = new Set(activeCats.rows.map((r) => r.CATEGORY_ID));
                for (const catId of categoryIds) {
                    if (!validSet.has(catId)) {
                        throw new AppError(400, `유효하지 않거나 비활성화된 카테고리(ID: ${catId})입니다.`);
                    }
                }
            }

            // 2) 게시물 본문 INSERT
            const postResult = await conn.execute(
                `INSERT INTO MYR_POSTS (
           POST_ID, MEMBER_ID, POST_TYPE, TITLE, CONTENT,
           LINK_URL, LINK_TITLE, LINK_DESCRIPTION, LINK_IMAGE,
           VIEW_COUNT, LIKE_COUNT, COMMENT_COUNT, POST_STATUS,
           CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_POSTS_SEQ.NEXTVAL, :memberId, :postType, :title, :content,
           :linkUrl, :linkTitle, :linkDescription, :linkImage,
           0, 0, 0, 'ACTIVE',
           SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING POST_ID INTO :postId`,
                {
                    memberId: req.user.userId,
                    postType,
                    title,
                    content,
                    linkUrl,
                    linkTitle,
                    linkDescription,
                    linkImage,
                    postId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
                }
            );

            const postId = postResult.outBinds.postId[0];

            // 3) 첨부 이미지 INSERT
            for (let i = 0; i < uploadedFiles.length; i += 1) {
                const file = uploadedFiles[i];
                const ext = path.extname(file.originalname).replace('.', '').toUpperCase();
                const imageUrl = `/uploads/posts/${file.filename}`;

                await conn.execute(
                    `INSERT INTO MYR_POST_IMAGES (
             IMAGE_ID, POST_ID, IMAGE_URL, ORIGINAL_FILENAME, STORED_FILENAME,
             FILE_EXTENSION, FILE_SIZE, DISPLAY_ORDER, CREATED_AT
           ) VALUES (
             MYR_POST_IMAGES_SEQ.NEXTVAL, :postId, :imageUrl, :origName, :storedName,
             :ext, :fileSize, :displayOrder, SYSTIMESTAMP
           )`,
                    {
                        postId,
                        imageUrl,
                        origName: file.originalname.slice(0, 255),
                        storedName: file.filename,
                        ext,
                        fileSize: file.size,
                        displayOrder: i + 1,
                    }
                );
            }

            // 4) 카테고리 매핑 INSERT
            for (const categoryId of categoryIds) {
                await conn.execute(
                    `INSERT INTO MYR_POST_CATEGORIES (POST_ID, CATEGORY_ID, CREATED_AT)
           VALUES (:postId, :categoryId, SYSTIMESTAMP)`,
                    { postId, categoryId }
                );
            }

            // 5) 태그 조회 또는 신규 생성 후 매핑 INSERT
            for (const tagName of rawTags) {
                const normalizedName = tagName.toLowerCase();
                const tagCheck = await conn.execute(
                    `SELECT TAG_ID, IS_ACTIVE FROM MYR_TAGS WHERE NORMALIZED_NAME = :normalizedName`,
                    { normalizedName }
                );

                let tagId;
                if (tagCheck.rows.length > 0) {
                    if (tagCheck.rows[0].IS_ACTIVE !== 'Y') {
                        throw new AppError(400, `사용이 제한된 태그(#${tagName})입니다.`);
                    }
                    tagId = tagCheck.rows[0].TAG_ID;
                } else {
                    const insertTag = await conn.execute(
                        `INSERT INTO MYR_TAGS (
               TAG_ID, TAG_NAME, NORMALIZED_NAME, CREATED_BY, IS_ACTIVE, CREATED_AT
             ) VALUES (
               MYR_TAGS_SEQ.NEXTVAL, :tagName, :normalizedName, :createdBy, 'Y', SYSTIMESTAMP
             )
             RETURNING TAG_ID INTO :newTagId`,
                        {
                            tagName: tagName.slice(0, 100),
                            normalizedName: normalizedName.slice(0, 100),
                            createdBy: req.user.userId,
                            newTagId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
                        }
                    );
                    tagId = insertTag.outBinds.newTagId[0];
                }

                await conn.execute(
                    `INSERT INTO MYR_POST_TAGS (POST_ID, TAG_ID, CREATED_AT)
           VALUES (:postId, :tagId, SYSTIMESTAMP)`,
                    { postId, tagId }
                );
            }

            return postId;
        });

        sendSuccess(res, {
            statusCode: 201,
            message: '게시물이 등록되었습니다.',
            data: { postId: newPostId },
        });
    } catch (err) {
        // DB 트랜잭션 실패 시 이미 디스크에 올라간 파일 보상 삭제
        removeUploadedFiles(uploadedFiles);
        next(err);
    }
}

/**
 * 2. 게시물 목록 조회 (최신순 latest / 인기순 popular / 카테고리 필터 지원)
 * GET /api/posts
 */
export async function getPosts(req, res, next) {
  try {
    const sort = req.query.sort === 'popular' ? 'popular' : 'latest';
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const currentUserId = req.user?.userId || null;

    const orderByClause =
      sort === 'popular'
        ? 'p.LIKE_COUNT DESC, p.CREATED_AT DESC'
        : 'p.CREATED_AT DESC';

    const conditions = [`p.POST_STATUS = 'ACTIVE'`];
    const binds = {};

    if (categoryId && Number.isInteger(categoryId) && categoryId > 0) {
      conditions.push(`EXISTS (
        SELECT 1 FROM MYR_POST_CATEGORIES pc
        WHERE pc.POST_ID = p.POST_ID AND pc.CATEGORY_ID = :categoryId
      )`);
      binds.categoryId = categoryId;
    }

    if (currentUserId) {
      binds.currentUserId = currentUserId;
      conditions.push(`NOT EXISTS (
        SELECT 1 FROM MYR_BLOCKS b
        WHERE (b.BLOCKER_ID = :currentUserId AND b.BLOCKED_ID = p.MEMBER_ID)
           OR (b.BLOCKER_ID = p.MEMBER_ID AND b.BLOCKED_ID = :currentUserId)
      )`);
    }

    const result = await executeQuery(
      `SELECT
         p.POST_ID, p.MEMBER_ID, m.LOGIN_ID, m.USERNAME, m.PROFILE_IMAGE,
         p.POST_TYPE, p.TITLE, p.CONTENT, p.LINK_URL, p.LINK_TITLE,
         p.VIEW_COUNT, p.LIKE_COUNT, p.COMMENT_COUNT, p.CREATED_AT,
         (SELECT IMAGE_URL FROM MYR_POST_IMAGES pi WHERE pi.POST_ID = p.POST_ID AND pi.DISPLAY_ORDER = 1) AS THUMBNAIL_URL
       FROM MYR_POSTS p
       JOIN MYR_MEMBERS m ON p.MEMBER_ID = m.MEMBER_ID
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderByClause}`,
      binds
    );

    sendSuccess(res, {
      message: '게시물 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 게시물 상세 조회 (조회수 증가 + 이미지/카테고리/태그 포함)
 * GET /api/posts/:postId
 */
export async function getPostDetail(req, res, next) {
    try {
        const postId = Number(req.params.postId);
        if (!Number.isInteger(postId) || postId <= 0) {
            throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
        }

        const postResult = await executeQuery(
            `SELECT
         p.POST_ID, p.MEMBER_ID, m.LOGIN_ID, m.USERNAME, m.PROFILE_IMAGE,
         p.POST_TYPE, p.TITLE, p.CONTENT, p.LINK_URL, p.LINK_TITLE,
         p.LINK_DESCRIPTION, p.LINK_IMAGE,
         p.VIEW_COUNT, p.LIKE_COUNT, p.COMMENT_COUNT, p.POST_STATUS,
         p.CREATED_AT, p.UPDATED_AT
       FROM MYR_POSTS p
       JOIN MYR_MEMBERS m ON p.MEMBER_ID = m.MEMBER_ID
       WHERE p.POST_ID = :postId AND p.POST_STATUS = 'ACTIVE'`,
            { postId }
        );

        if (postResult.rows.length === 0) {
            throw new AppError(404, '존재하지 않거나 삭제된 게시물입니다.');
        }

        // 조회수 1 증가
        await executeQuery(
            `UPDATE MYR_POSTS SET VIEW_COUNT = VIEW_COUNT + 1 WHERE POST_ID = :postId`,
            { postId },
            { autoCommit: true }
        );

        const [imagesRes, categoriesRes, tagsRes] = await Promise.all([
            executeQuery(
                `SELECT IMAGE_ID, IMAGE_URL, ORIGINAL_FILENAME, FILE_EXTENSION, FILE_SIZE, DISPLAY_ORDER
         FROM MYR_POST_IMAGES
         WHERE POST_ID = :postId
         ORDER BY DISPLAY_ORDER ASC`,
                { postId }
            ),
            executeQuery(
                `SELECT c.CATEGORY_ID, c.CATEGORY_CODE, c.CATEGORY_NAME
         FROM MYR_POST_CATEGORIES pc
         JOIN MYR_CATEGORIES c ON pc.CATEGORY_ID = c.CATEGORY_ID
         WHERE pc.POST_ID = :postId`,
                { postId }
            ),
            executeQuery(
                `SELECT t.TAG_ID, t.TAG_NAME
         FROM MYR_POST_TAGS pt
         JOIN MYR_TAGS t ON pt.TAG_ID = t.TAG_ID
         WHERE pt.POST_ID = :postId`,
                { postId }
            ),
        ]);

            const post = toJson(postResult.rows[0]);
    post.VIEW_COUNT += 1;
    post.images = toJson(imagesRes.rows);
    post.categories = toJson(categoriesRes.rows);
    post.tags = toJson(tagsRes.rows);

    sendSuccess(res, {
      message: '게시물 상세 조회 성공',
      data: post,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 게시물 삭제 (논리 삭제 + 파일 삭제 로그 추적)
 * DELETE /api/posts/:postId
 */
export async function deletePost(req, res, next) {
  try {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }

    const filesToDelete = await withTransaction(async (conn) => {
      const checkRes = await conn.execute(
        `SELECT MEMBER_ID, POST_STATUS FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );

      if (checkRes.rows.length === 0 || checkRes.rows[0].POST_STATUS === 'DELETED') {
        throw new AppError(404, '이미 삭제되었거나 존재하지 않는 게시물입니다.');
      }

      const ownerId = checkRes.rows[0].MEMBER_ID;
      if (ownerId !== req.user.userId && req.user.role !== 'ADMIN') {
        throw new AppError(403, '게시물을 삭제할 권한이 없습니다.');
      }

      // 첨부 이미지 조회 및 파일 삭제 로그(PENDING) 선기록
      const imgRes = await conn.execute(
        `SELECT IMAGE_ID, STORED_FILENAME FROM MYR_POST_IMAGES WHERE POST_ID = :postId`,
        { postId }
      );

      const deleteTargets = [];
      for (const img of imgRes.rows) {
        const fullPath = path.resolve('uploads', 'posts', img.STORED_FILENAME);
        const logRes = await conn.execute(
          `INSERT INTO MYR_FILE_DELETE_LOGS (
             DELETE_LOG_ID, IMAGE_ID, POST_ID, FILE_PATH, DELETE_STATUS,
             ATTEMPT_COUNT, CREATED_AT, UPDATED_AT
           ) VALUES (
             MYR_FILE_DELETE_LOGS_SEQ.NEXTVAL, :imageId, :postId, :filePath, 'PENDING',
             0, SYSTIMESTAMP, SYSTIMESTAMP
           )
           RETURNING DELETE_LOG_ID INTO :logId`,
          {
            imageId: img.IMAGE_ID,
            postId,
            filePath: fullPath,
            logId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          }
        );

        deleteTargets.push({
          deleteLogId: logRes.outBinds.logId[0],
          fullPath,
        });
      }

      // 이미지 메타데이터 삭제 및 게시물 논리 삭제
      await conn.execute(`DELETE FROM MYR_POST_IMAGES WHERE POST_ID = :postId`, { postId });
      await conn.execute(
        `UPDATE MYR_POSTS
         SET POST_STATUS = 'DELETED',
             DELETED_AT = SYSTIMESTAMP,
             UPDATED_AT = SYSTIMESTAMP
         WHERE POST_ID = :postId`,
        { postId }
      );

      return deleteTargets;
    });

    // DB 커밋 이후 실제 파일 삭제 및 로그 상태 업데이트
    for (const target of filesToDelete) {
      try {
        if (fs.existsSync(target.fullPath)) {
          fs.unlinkSync(target.fullPath);
        }
        await executeQuery(
          `UPDATE MYR_FILE_DELETE_LOGS
           SET DELETE_STATUS = 'SUCCESS',
               ATTEMPT_COUNT = ATTEMPT_COUNT + 1,
               DELETED_AT = SYSTIMESTAMP,
               UPDATED_AT = SYSTIMESTAMP
           WHERE DELETE_LOG_ID = :deleteLogId`,
          { deleteLogId: target.deleteLogId },
          { autoCommit: true }
        );
      } catch (fileErr) {
        await executeQuery(
          `UPDATE MYR_FILE_DELETE_LOGS
           SET DELETE_STATUS = 'FAILED',
               ATTEMPT_COUNT = ATTEMPT_COUNT + 1,
               ERROR_MESSAGE = :errMsg,
               UPDATED_AT = SYSTIMESTAMP
           WHERE DELETE_LOG_ID = :deleteLogId`,
          {
            deleteLogId: target.deleteLogId,
            errMsg: String(fileErr.message).slice(0, 2000),
          },
          { autoCommit: true }
        );
      }
    }

    sendSuccess(res, {
      message: '게시물이 삭제되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. 통합 검색 (게시물 + 태그 + 회원)
 * GET /api/posts/search?q=검색어
 */
export async function searchAll(req, res, next) {
  try {
    const rawKeyword = req.query.q?.trim();
    if (!rawKeyword) {
      return sendSuccess(res, {
        message: '검색어를 입력해 주세요.',
        data: { posts: [], tags: [], members: [] },
      });
    }

    const kw = `%${rawKeyword.toLowerCase()}%`;
    const tagKw = `%${rawKeyword.replace(/^#/, '').toLowerCase()}%`;

    const [postsRes, tagsRes, membersRes] = await Promise.all([
      executeQuery(
        `SELECT p.POST_ID, p.POST_TYPE, p.TITLE, p.CONTENT, p.LIKE_COUNT, p.COMMENT_COUNT, p.CREATED_AT,
                m.LOGIN_ID, m.USERNAME
         FROM MYR_POSTS p
         JOIN MYR_MEMBERS m ON p.MEMBER_ID = m.MEMBER_ID
         WHERE p.POST_STATUS = 'ACTIVE'
           AND (LOWER(p.TITLE) LIKE :kw OR DBMS_LOB.INSTR(LOWER(p.CONTENT), :plainKw) > 0)
         ORDER BY p.CREATED_AT DESC`,
        { kw, plainKw: rawKeyword.toLowerCase() }
      ),
      executeQuery(
        `SELECT t.TAG_ID, t.TAG_NAME,
                (SELECT COUNT(*) FROM MYR_POST_TAGS pt
                 JOIN MYR_POSTS p ON pt.POST_ID = p.POST_ID
                 WHERE pt.TAG_ID = t.TAG_ID AND p.POST_STATUS = 'ACTIVE') AS POST_COUNT
         FROM MYR_TAGS t
         WHERE t.IS_ACTIVE = 'Y' AND t.NORMALIZED_NAME LIKE :tagKw
         ORDER BY POST_COUNT DESC`,
        { tagKw }
      ),
      executeQuery(
        `SELECT MEMBER_ID, LOGIN_ID, USERNAME, BIO
         FROM MYR_MEMBERS
         WHERE MEMBER_STATUS = 'ACTIVE'
           AND (LOWER(LOGIN_ID) LIKE :kw OR LOWER(USERNAME) LIKE :kw)
         ORDER BY CREATED_AT DESC`,
        { kw }
      ),
    ]);

    sendSuccess(res, {
      message: '통합 검색 성공',
      data: {
        posts: toJson(postsRes.rows),
        tags: toJson(tagsRes.rows),
        members: toJson(membersRes.rows),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 6. 게시물 수정 (ORA-00932 해결 + 기존 이미지 선택 삭제 및 새 이미지 추가 첨부 지원)
 * PATCH /api/posts/:postId
 */
export async function updatePost(req, res, next) {
  const uploadedFiles = req.files || [];
  try {
    const postId = Number(req.params.postId);
    const memberId = req.user.userId;

    if (!Number.isInteger(postId) || postId <= 0) {
      throw new AppError(400, '올바르지 않은 게시물 번호입니다.');
    }

    const title = req.body.title !== undefined ? (req.body.title?.trim() || null) : undefined;
    const content = req.body.content !== undefined ? (req.body.content?.trim() || null) : undefined;
    const linkUrl = req.body.linkUrl !== undefined ? (req.body.linkUrl?.trim() || null) : undefined;
    const linkTitle = req.body.linkTitle !== undefined ? (req.body.linkTitle?.trim() || null) : undefined;

    // 유지할 기존 이미지 ID 목록 (전달된 경우에만 이미지 정리 수행)
    const hasKeepImageIds = req.body.keepImageIds !== undefined;
    const keepImageIds = hasKeepImageIds
      ? new Set(parseArrayField(req.body.keepImageIds).map(Number).filter(Boolean))
      : null;

    const filesToDelete = await withTransaction(async (conn) => {
      const checkRes = await conn.execute(
        `SELECT MEMBER_ID, POST_TYPE, POST_STATUS FROM MYR_POSTS WHERE POST_ID = :postId`,
        { postId }
      );
      if (checkRes.rows.length === 0 || checkRes.rows[0].POST_STATUS !== 'ACTIVE') {
        throw new AppError(404, '존재하지 않거나 삭제된 게시물입니다.');
      }

      const post = checkRes.rows[0];
      if (post.MEMBER_ID !== memberId) {
        throw new AppError(403, '본인이 작성한 게시물만 수정할 수 있습니다.');
      }

      if (post.POST_TYPE === 'TEXT' && content !== undefined && !content) {
        throw new AppError(400, 'TEXT 게시물은 본문 내용이 필수입니다.');
      }
      if (post.POST_TYPE === 'LINK' && linkUrl !== undefined && !linkUrl) {
        throw new AppError(400, 'LINK 게시물은 링크 URL이 필수입니다.');
      }

      // 1) 기존 이미지 조회 및 삭제 대상 선별
      const existingImgsRes = await conn.execute(
        `SELECT IMAGE_ID, STORED_FILENAME, DISPLAY_ORDER
         FROM MYR_POST_IMAGES
         WHERE POST_ID = :postId
         ORDER BY DISPLAY_ORDER ASC`,
        { postId }
      );

      const deleteTargets = [];
      let remainingCount = existingImgsRes.rows.length;

      if (hasKeepImageIds) {
        const toRemove = existingImgsRes.rows.filter((img) => !keepImageIds.has(img.IMAGE_ID));
        remainingCount = existingImgsRes.rows.length - toRemove.length;

        for (const img of toRemove) {
          const fullPath = path.resolve('uploads', 'posts', img.STORED_FILENAME);
          const logRes = await conn.execute(
            `INSERT INTO MYR_FILE_DELETE_LOGS (
               DELETE_LOG_ID, IMAGE_ID, POST_ID, FILE_PATH, DELETE_STATUS,
               ATTEMPT_COUNT, CREATED_AT, UPDATED_AT
             ) VALUES (
               MYR_FILE_DELETE_LOGS_SEQ.NEXTVAL, :imageId, :postId, :filePath, 'PENDING',
               0, SYSTIMESTAMP, SYSTIMESTAMP
             )
             RETURNING DELETE_LOG_ID INTO :logId`,
            {
              imageId: img.IMAGE_ID,
              postId,
              filePath: fullPath,
              logId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            }
          );
          deleteTargets.push({ deleteLogId: logRes.outBinds.logId[0], fullPath });
          await conn.execute(`DELETE FROM MYR_POST_IMAGES WHERE IMAGE_ID = :imageId`, { imageId: img.IMAGE_ID });
        }
      }

      // 2) 총 이미지 개수(남은 이미지 + 새 이미지) 검증
      const totalImageCount = remainingCount + uploadedFiles.length;
      if (totalImageCount > 5) {
        throw new AppError(400, `게시물당 이미지는 최대 5장까지 첨부할 수 있습니다. (현재 ${totalImageCount}장)`);
      }
      if (post.POST_TYPE === 'IMAGE' && totalImageCount === 0) {
        throw new AppError(400, 'IMAGE 게시물은 최소 1장 이상의 이미지가 필요합니다.');
      }

      // 3) 남은 기존 이미지 DISPLAY_ORDER 재정렬 후 새 이미지 추가 INSERT
      const keptRows = await conn.execute(
        `SELECT IMAGE_ID FROM MYR_POST_IMAGES WHERE POST_ID = :postId ORDER BY DISPLAY_ORDER ASC`,
        { postId }
      );
      for (let i = 0; i < keptRows.rows.length; i += 1) {
        await conn.execute(
          `UPDATE MYR_POST_IMAGES SET DISPLAY_ORDER = :ord WHERE IMAGE_ID = :imageId`,
          { ord: i + 1, imageId: keptRows.rows[i].IMAGE_ID }
        );
      }

      let nextOrder = keptRows.rows.length + 1;
      for (const file of uploadedFiles) {
        const ext = path.extname(file.originalname).replace('.', '').toUpperCase();
        const imageUrl = `/uploads/posts/${file.filename}`;
        await conn.execute(
          `INSERT INTO MYR_POST_IMAGES (
             IMAGE_ID, POST_ID, IMAGE_URL, ORIGINAL_FILENAME, STORED_FILENAME,
             FILE_EXTENSION, FILE_SIZE, DISPLAY_ORDER, CREATED_AT
           ) VALUES (
             MYR_POST_IMAGES_SEQ.NEXTVAL, :postId, :imageUrl, :origName, :storedName,
             :ext, :fileSize, :displayOrder, SYSTIMESTAMP
           )`,
          {
            postId,
            imageUrl,
            origName: file.originalname.slice(0, 255),
            storedName: file.filename,
            ext,
            fileSize: file.size,
            displayOrder: nextOrder,
          }
        );
        nextOrder += 1;
      }

      // 4) 동적 SET 절로 CLOB 타입 충돌(ORA-00932) 없이 본문/제목/링크 업데이트
      const setClauses = ['UPDATED_AT = SYSTIMESTAMP'];
      const binds = { postId };

      if (title !== undefined) {
        setClauses.push('TITLE = :title');
        binds.title = title;
      }
      if (content !== undefined) {
        setClauses.push('CONTENT = :content');
        binds.content = content;
      }
      if (linkUrl !== undefined) {
        setClauses.push('LINK_URL = :linkUrl');
        binds.linkUrl = linkUrl;
      }
      if (linkTitle !== undefined) {
        setClauses.push('LINK_TITLE = :linkTitle');
        binds.linkTitle = linkTitle;
      }

      await conn.execute(
        `UPDATE MYR_POSTS SET ${setClauses.join(', ')} WHERE POST_ID = :postId`,
        binds
      );

      return deleteTargets;
    });

    // 5) DB 커밋 후 삭제된 기존 이미지 물리 파일 삭제 및 로그 갱신
    for (const target of filesToDelete) {
      try {
        if (fs.existsSync(target.fullPath)) fs.unlinkSync(target.fullPath);
        await executeQuery(
          `UPDATE MYR_FILE_DELETE_LOGS
           SET DELETE_STATUS = 'SUCCESS', ATTEMPT_COUNT = ATTEMPT_COUNT + 1, DELETED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP
           WHERE DELETE_LOG_ID = :deleteLogId`,
          { deleteLogId: target.deleteLogId },
          { autoCommit: true }
        );
      } catch (fileErr) {
        await executeQuery(
          `UPDATE MYR_FILE_DELETE_LOGS
           SET DELETE_STATUS = 'FAILED', ATTEMPT_COUNT = ATTEMPT_COUNT + 1, ERROR_MESSAGE = :errMsg, UPDATED_AT = SYSTIMESTAMP
           WHERE DELETE_LOG_ID = :deleteLogId`,
          { deleteLogId: target.deleteLogId, errMsg: String(fileErr.message).slice(0, 2000) },
          { autoCommit: true }
        );
      }
    }

    sendSuccess(res, {
      message: '게시물이 수정되었습니다.',
      data: { postId },
    });
  } catch (err) {
    removeUploadedFiles(uploadedFiles);
    next(err);
  }
}
