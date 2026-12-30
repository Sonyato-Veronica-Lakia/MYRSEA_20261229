//내 설정 조회, 프로필·관심사·외부링크 수정, 비밀번호 변경, 회원 탈퇴

import bcrypt from 'bcrypt';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const SALT_ROUNDS = 10;

/**
 * 1. 내 프로필 설정 상세 조회 (관심 카테고리 및 외부 링크 포함)
 * GET /api/members/me/settings
 */
export async function getMySettings(req, res, next) {
  try {
    const memberId = req.user.userId;

    const [memberRes, interestsRes, linksRes] = await Promise.all([
      executeQuery(
        `SELECT MEMBER_ID, EMAIL, LOGIN_ID, USERNAME, PROFILE_IMAGE, BIO,
                PUBLIC_EMAIL, IS_PUBLIC_EMAIL, MEMBER_ROLE, MEMBER_STATUS
         FROM MYR_MEMBERS
         WHERE MEMBER_ID = :memberId`,
        { memberId }
      ),
      executeQuery(
        `SELECT mi.CATEGORY_ID, c.CATEGORY_NAME
         FROM MYR_MEMBER_INTERESTS mi
         JOIN MYR_CATEGORIES c ON mi.CATEGORY_ID = c.CATEGORY_ID
         WHERE mi.MEMBER_ID = :memberId`,
        { memberId }
      ),
      executeQuery(
        `SELECT PROFILE_LINK_ID, LINK_TYPE, LINK_URL, DISPLAY_NAME, DISPLAY_ORDER
         FROM MYR_MEMBER_PROFILE_LINKS
         WHERE MEMBER_ID = :memberId
         ORDER BY DISPLAY_ORDER ASC`,
        { memberId }
      ),
    ]);

    sendSuccess(res, {
      message: '내 설정 정보 조회 성공',
      data: {
        member: toJson(memberRes.rows[0]),
        interests: toJson(interestsRes.rows),
        profileLinks: toJson(linksRes.rows),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 프로필, 관심 카테고리, 외부 링크 수정
 * PATCH /api/members/me/profile
 */
export async function updateMyProfile(req, res, next) {
  try {
    const memberId = req.user.userId;
    const username = req.body.username?.trim();
    const bio = req.body.bio?.trim() || null;
    const publicEmail = req.body.publicEmail?.trim() || null;
    const isPublicEmail = req.body.isPublicEmail === true || req.body.isPublicEmail === 'Y' ? 'Y' : 'N';

    const interestCategoryIds = Array.isArray(req.body.interestCategoryIds)
      ? [...new Set(req.body.interestCategoryIds.map(Number).filter(Boolean))]
      : null;

    const profileLinks = Array.isArray(req.body.profileLinks) ? req.body.profileLinks : null;

    if (!username || username.length < 2 || username.length > 50) {
      throw new AppError(400, '닉네임은 2~50자 사이로 입력해 주세요.');
    }
    if (bio && bio.length > 500) {
      throw new AppError(400, '소개글은 최대 500자까지 입력할 수 있습니다.');
    }
    if (isPublicEmail === 'Y' && !publicEmail) {
      throw new AppError(400, '이메일 공개를 활성화하려면 공개 연락 이메일을 입력해야 합니다.');
    }
    if (interestCategoryIds && interestCategoryIds.length > 5) {
      throw new AppError(400, '관심 카테고리는 최대 5개까지 선택할 수 있습니다.');
    }
    if (profileLinks && profileLinks.length > 5) {
      throw new AppError(400, '외부 프로필 링크는 최대 5개까지 등록할 수 있습니다.');
    }

    await withTransaction(async (conn) => {
      // 1) 기본 프로필 정보 UPDATE
      await conn.execute(
        `UPDATE MYR_MEMBERS
         SET USERNAME = :username,
             BIO = :bio,
             PUBLIC_EMAIL = :publicEmail,
             IS_PUBLIC_EMAIL = :isPublicEmail,
             UPDATED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId`,
        { username, bio, publicEmail, isPublicEmail, memberId }
      );

      // 2) 관심 카테고리 갱신 (전달된 경우)
      if (interestCategoryIds !== null) {
        if (interestCategoryIds.length > 0) {
          const activeCats = await conn.execute(`SELECT CATEGORY_ID FROM MYR_CATEGORIES WHERE IS_ACTIVE = 'Y'`);
          const validSet = new Set(activeCats.rows.map((r) => r.CATEGORY_ID));
          for (const catId of interestCategoryIds) {
            if (!validSet.has(catId)) {
              throw new AppError(400, `유효하지 않거나 비활성화된 카테고리(ID: ${catId})입니다.`);
            }
          }
        }

        await conn.execute(`DELETE FROM MYR_MEMBER_INTERESTS WHERE MEMBER_ID = :memberId`, { memberId });
        for (const categoryId of interestCategoryIds) {
          await conn.execute(
            `INSERT INTO MYR_MEMBER_INTERESTS (MEMBER_ID, CATEGORY_ID, CREATED_AT)
             VALUES (:memberId, :categoryId, SYSTIMESTAMP)`,
            { memberId, categoryId }
          );
        }
      }

      // 3) 외부 프로필 링크 갱신 (전달된 경우)
      if (profileLinks !== null) {
        await conn.execute(`DELETE FROM MYR_MEMBER_PROFILE_LINKS WHERE MEMBER_ID = :memberId`, { memberId });
        for (let i = 0; i < profileLinks.length; i += 1) {
          const link = profileLinks[i];
          if (!link.linkUrl?.trim()) continue;
          await conn.execute(
            `INSERT INTO MYR_MEMBER_PROFILE_LINKS (
               PROFILE_LINK_ID, MEMBER_ID, LINK_TYPE, LINK_URL, DISPLAY_NAME,
               DISPLAY_ORDER, CREATED_AT, UPDATED_AT
             ) VALUES (
               MYR_MEMBER_PROFILE_LINKS_SEQ.NEXTVAL, :memberId, :linkType, :linkUrl, :displayName,
               :displayOrder, SYSTIMESTAMP, SYSTIMESTAMP
             )`,
            {
              memberId,
              linkType: (link.linkType || 'WEBSITE').trim().slice(0, 30),
              linkUrl: link.linkUrl.trim().slice(0, 2000),
              displayName: link.displayName?.trim().slice(0, 100) || null,
              displayOrder: i + 1,
            }
          );
        }
      }
    });

    sendSuccess(res, {
      message: '프로필 설정이 저장되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 비밀번호 변경 (기존 비밀번호 확인 + 기존 모든 세션 무효화)
 * PATCH /api/members/me/password
 */
export async function changeMyPassword(req, res, next) {
  try {
    const memberId = req.user.userId;
    const currentPassword = req.body.currentPassword;
    const newPassword = req.body.newPassword;

    if (!currentPassword || !newPassword) {
      throw new AppError(400, '현재 비밀번호와 새 비밀번호를 모두 입력해 주세요.');
    }
    if (newPassword.length < 8) {
      throw new AppError(400, '새 비밀번호는 최소 8자 이상이어야 합니다.');
    }

    const memberRes = await executeQuery(
      `SELECT PASSWORD_HASH FROM MYR_MEMBERS WHERE MEMBER_ID = :memberId`,
      { memberId }
    );
    const currentHash = memberRes.rows[0]?.PASSWORD_HASH;
    if (!currentHash || !(await bcrypt.compare(currentPassword, currentHash))) {
      throw new AppError(401, '현재 비밀번호가 일치하지 않습니다.', 'INVALID_CURRENT_PASSWORD');
    }

    const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE MYR_MEMBERS
         SET PASSWORD_HASH = :newHash, UPDATED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId`,
        { newHash, memberId }
      );

      // 기존 로그인 세션 전체 무효화
      await conn.execute(
        `UPDATE MYR_LOGIN_SESSIONS
         SET REVOKED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId AND REVOKED_AT IS NULL`,
        { memberId }
      );
    });

    sendSuccess(res, {
      message: '비밀번호가 변경되었으며 보안을 위해 기존 로그인 세션이 모두 만료되었습니다. 다시 로그인해 주세요.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 회원 탈퇴 (비식별화 처리 + 세션 무효화, 아카이브 이력·평가 보존)
 * DELETE /api/members/me
 */
export async function withdrawMyAccount(req, res, next) {
  try {
    const memberId = req.user.userId;
    const password = req.body.password;

    if (!password) {
      throw new AppError(400, '회원 탈퇴를 위해 현재 비밀번호를 입력해 주세요.');
    }

    const memberRes = await executeQuery(
      `SELECT PASSWORD_HASH, MEMBER_ROLE FROM MYR_MEMBERS WHERE MEMBER_ID = :memberId`,
      { memberId }
    );
    const member = memberRes.rows[0];
    if (!member?.PASSWORD_HASH || !(await bcrypt.compare(password, member.PASSWORD_HASH))) {
      throw new AppError(401, '비밀번호가 일치하지 않습니다.');
    }

    await withTransaction(async (conn) => {
      // CK_MEMBERS_STATUS_FIELDS 준수: WITHDRAWN 시 EMAIL=NULL, PASSWORD_HASH=NULL, WITHDRAWN_AT NOT NULL
      await conn.execute(
        `UPDATE MYR_MEMBERS
         SET MEMBER_STATUS = 'WITHDRAWN',
             EMAIL = NULL,
             PASSWORD_HASH = NULL,
             PUBLIC_EMAIL = NULL,
             IS_PUBLIC_EMAIL = 'N',
             WITHDRAWN_AT = SYSTIMESTAMP,
             UPDATED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId`,
        { memberId }
      );

      await conn.execute(
        `UPDATE MYR_LOGIN_SESSIONS
         SET REVOKED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId AND REVOKED_AT IS NULL`,
        { memberId }
      );
    });

    sendSuccess(res, {
      message: '회원 탈퇴가 완료되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}
