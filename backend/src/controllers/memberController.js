//회원 프로필 조회(팔로워/팔로잉 수, 현재 로그인 사용자의 팔로우/차단 여부 포함), 
//팔로우 토글, 차단 토글(차단 시 기존 팔로우 관계 양방향 해제)을 처리합니다.


import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

/**
 * 1. 회원 프로필 조회 (로그인 아이디 기준)
 * GET /api/members/:loginId
 */
export async function getMemberProfile(req, res, next) {
  try {
    const loginId = req.params.loginId?.trim();
    const viewerId = req.user?.userId || null;

    const memberRes = await executeQuery(
      `SELECT
         MEMBER_ID, LOGIN_ID, USERNAME, PROFILE_IMAGE, BIO,
         CASE WHEN IS_PUBLIC_EMAIL = 'Y' THEN PUBLIC_EMAIL ELSE NULL END AS PUBLIC_EMAIL,
         IS_PUBLIC_EMAIL, MEMBER_ROLE, MEMBER_STATUS, CREATED_AT
       FROM MYR_MEMBERS
       WHERE LOWER(TRIM(LOGIN_ID)) = LOWER(:loginId)`,
      { loginId }
    );

    if (memberRes.rows.length === 0 || memberRes.rows[0].MEMBER_STATUS === 'WITHDRAWN') {
      throw new AppError(404, '존재하지 않거나 탈퇴한 회원입니다.');
    }

    const targetMember = toJson(memberRes.rows[0]);
    const targetId = targetMember.MEMBER_ID;

    const [followerRes, followingRes, postsRes] = await Promise.all([
      executeQuery(`SELECT COUNT(*) AS CNT FROM MYR_FOLLOWS WHERE FOLLOWING_ID = :targetId`, { targetId }),
      executeQuery(`SELECT COUNT(*) AS CNT FROM MYR_FOLLOWS WHERE FOLLOWER_ID = :targetId`, { targetId }),
      executeQuery(
        `SELECT POST_ID, POST_TYPE, TITLE, CONTENT, LIKE_COUNT, COMMENT_COUNT, CREATED_AT
         FROM MYR_POSTS
         WHERE MEMBER_ID = :targetId AND POST_STATUS = 'ACTIVE'
         ORDER BY CREATED_AT DESC`,
        { targetId }
      ),
    ]);

    let isFollowing = false;
    let isBlocked = false;

    if (viewerId && viewerId !== targetId) {
      const [followCheck, blockCheck] = await Promise.all([
        executeQuery(
          `SELECT FOLLOW_ID FROM MYR_FOLLOWS WHERE FOLLOWER_ID = :viewerId AND FOLLOWING_ID = :targetId`,
          { viewerId, targetId }
        ),
        executeQuery(
          `SELECT BLOCK_ID FROM MYR_BLOCKS WHERE BLOCKER_ID = :viewerId AND BLOCKED_ID = :targetId`,
          { viewerId, targetId }
        ),
      ]);
      isFollowing = followCheck.rows.length > 0;
      isBlocked = blockCheck.rows.length > 0;
    }

    sendSuccess(res, {
      message: '회원 프로필 조회 성공',
      data: {
        profile: targetMember,
        stats: {
          followerCount: followerRes.rows[0].CNT,
          followingCount: followingRes.rows[0].CNT,
          postCount: postsRes.rows.length,
        },
        relation: {
          isMe: viewerId === targetId,
          isFollowing,
          isBlocked,
        },
        posts: toJson(postsRes.rows),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 팔로우 / 언팔로우 토글
 * POST /api/members/:loginId/follow
 */
export async function toggleFollow(req, res, next) {
  try {
    const loginId = req.params.loginId?.trim();
    const followerId = req.user.userId;

    const following = await withTransaction(async (conn) => {
      const targetRes = await conn.execute(
        `SELECT MEMBER_ID, MEMBER_STATUS FROM MYR_MEMBERS WHERE LOWER(TRIM(LOGIN_ID)) = LOWER(:loginId)`,
        { loginId }
      );

      if (targetRes.rows.length === 0 || targetRes.rows[0].MEMBER_STATUS !== 'ACTIVE') {
        throw new AppError(404, '팔로우할 수 없는 회원입니다.');
      }

      const followingId = targetRes.rows[0].MEMBER_ID;
      if (followerId === followingId) {
        throw new AppError(400, '자기 자신은 팔로우할 수 없습니다.');
      }

      // 양방향 차단 여부 확인
      const blockRes = await conn.execute(
        `SELECT BLOCK_ID FROM MYR_BLOCKS
         WHERE (BLOCKER_ID = :followerId AND BLOCKED_ID = :followingId)
            OR (BLOCKER_ID = :followingId AND BLOCKED_ID = :followerId)`,
        { followerId, followingId }
      );
      if (blockRes.rows.length > 0) {
        throw new AppError(403, '차단 관계인 회원과는 팔로우할 수 없습니다.');
      }

      const followCheck = await conn.execute(
        `SELECT FOLLOW_ID FROM MYR_FOLLOWS
         WHERE FOLLOWER_ID = :followerId AND FOLLOWING_ID = :followingId`,
        { followerId, followingId }
      );

      if (followCheck.rows.length > 0) {
        await conn.execute(
          `DELETE FROM MYR_FOLLOWS WHERE FOLLOW_ID = :followId`,
          { followId: followCheck.rows[0].FOLLOW_ID }
        );
        return false;
      }

      await conn.execute(
        `INSERT INTO MYR_FOLLOWS (FOLLOW_ID, FOLLOWER_ID, FOLLOWING_ID, CREATED_AT)
         VALUES (MYR_FOLLOWS_SEQ.NEXTVAL, :followerId, :followingId, SYSTIMESTAMP)`,
        { followerId, followingId }
      );
      return true;
    });

    sendSuccess(res, {
      message: following ? '팔로우했습니다.' : '팔로우를 취소했습니다.',
      data: { loginId, following },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 회원 차단 / 차단 해제 토글 (차단 시 기존 팔로우 관계 해제)
 * POST /api/members/:loginId/block
 */
export async function toggleBlock(req, res, next) {
  try {
    const loginId = req.params.loginId?.trim();
    const blockerId = req.user.userId;

    const blocked = await withTransaction(async (conn) => {
      const targetRes = await conn.execute(
        `SELECT MEMBER_ID, MEMBER_STATUS FROM MYR_MEMBERS WHERE LOWER(TRIM(LOGIN_ID)) = LOWER(:loginId)`,
        { loginId }
      );

      if (targetRes.rows.length === 0 || targetRes.rows[0].MEMBER_STATUS === 'WITHDRAWN') {
        throw new AppError(404, '존재하지 않는 회원입니다.');
      }

      const blockedId = targetRes.rows[0].MEMBER_ID;
      if (blockerId === blockedId) {
        throw new AppError(400, '자기 자신은 차단할 수 없습니다.');
      }

      const blockCheck = await conn.execute(
        `SELECT BLOCK_ID FROM MYR_BLOCKS
         WHERE BLOCKER_ID = :blockerId AND BLOCKED_ID = :blockedId`,
        { blockerId, blockedId }
      );

      if (blockCheck.rows.length > 0) {
        await conn.execute(
          `DELETE FROM MYR_BLOCKS WHERE BLOCK_ID = :blockId`,
          { blockId: blockCheck.rows[0].BLOCK_ID }
        );
        return false;
      }

      // 차단 등록 및 기존 양방향 팔로우 자동 해제
      await conn.execute(
        `INSERT INTO MYR_BLOCKS (BLOCK_ID, BLOCKER_ID, BLOCKED_ID, CREATED_AT)
         VALUES (MYR_BLOCKS_SEQ.NEXTVAL, :blockerId, :blockedId, SYSTIMESTAMP)`,
        { blockerId, blockedId }
      );

      await conn.execute(
        `DELETE FROM MYR_FOLLOWS
         WHERE (FOLLOWER_ID = :blockerId AND FOLLOWING_ID = :blockedId)
            OR (FOLLOWER_ID = :blockedId AND FOLLOWING_ID = :blockerId)`,
        { blockerId, blockedId }
      );

      return true;
    });

    sendSuccess(res, {
      message: blocked ? '회원을 차단했습니다.' : '회원 차단을 해제했습니다.',
      data: { loginId, blocked },
    });
  } catch (err) {
    next(err);
  }
}
