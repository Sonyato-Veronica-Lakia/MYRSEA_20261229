//아이디 또는 이메일 로그인(실패 5회 시 10분 잠금), 
//로그인 세션(MYR_LOGIN_SESSIONS) 저장, 내 정보 조회, 
//로그아웃 시 세션 무효화를 처리합니다.


import bcrypt from 'bcrypt';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { generateAccessToken, generateRefreshToken, hashToken } from '../utils/jwt.js';

const MAX_LOGIN_FAILURES = 5;

function getClientIp(req) {
  return (req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '127.0.0.1').trim();
}

/**
 * 5. 로그인 (아이디 또는 이메일 지원, 실패 횟수 제한 및 세션 저장)
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const identifier = req.body.identifier?.trim();
    const password = req.body.password;
    const rememberMe = req.body.rememberMe === true || req.body.rememberMe === 'Y' ? 'Y' : 'N';
    const ipAddress = getClientIp(req);
    const deviceInfo = (req.headers['user-agent'] || '').slice(0, 500);

    if (!identifier || !password) {
      throw new AppError(400, '아이디(또는 이메일)와 비밀번호를 입력해 주세요.');
    }

    const attemptKey = identifier.toLowerCase().slice(0, 30);

    // 1) 로그인 잠금 상태 확인
    const attemptResult = await executeQuery(
      `SELECT ATTEMPT_ID, FAILURE_COUNT,
              CASE WHEN BLOCKED_UNTIL IS NOT NULL AND BLOCKED_UNTIL > SYSTIMESTAMP THEN 'Y' ELSE 'N' END AS IS_BLOCKED
       FROM MYR_LOGIN_ATTEMPTS
       WHERE LOGIN_ID = :attemptKey AND IP_ADDRESS = :ipAddress`,
      { attemptKey, ipAddress }
    );

    const attemptRow = attemptResult.rows[0];
    if (attemptRow && attemptRow.IS_BLOCKED === 'Y') {
      throw new AppError(429, '로그인 실패 횟수 초과로 일시 잠금되었습니다. 10분 후 다시 시도해 주세요.', 'LOGIN_BLOCKED');
    }

    // 2) 회원 조회 (LOGIN_ID 또는 EMAIL 일치)
    const memberResult = await executeQuery(
      `SELECT MEMBER_ID, EMAIL, PASSWORD_HASH, LOGIN_ID, USERNAME, MEMBER_ROLE, MEMBER_STATUS
       FROM MYR_MEMBERS
       WHERE LOWER(TRIM(LOGIN_ID)) = LOWER(:identifier)
          OR LOWER(TRIM(EMAIL)) = LOWER(:identifier)`,
      { identifier }
    );

    const member = memberResult.rows[0];

    if (member && member.MEMBER_STATUS === 'WITHDRAWN') {
      throw new AppError(401, '탈퇴 처리된 계정입니다.', 'MEMBER_WITHDRAWN');
    }

    const isPasswordValid = member && member.PASSWORD_HASH
      ? await bcrypt.compare(password, member.PASSWORD_HASH)
      : false;

    if (!isPasswordValid) {
      await withTransaction(async (conn) => {
        if (!attemptRow) {
          await conn.execute(
            `INSERT INTO MYR_LOGIN_ATTEMPTS (
               ATTEMPT_ID, LOGIN_ID, IP_ADDRESS, FAILURE_COUNT, LAST_ATTEMPT_AT, CREATED_AT, UPDATED_AT
             ) VALUES (
               MYR_LOGIN_ATTEMPTS_SEQ.NEXTVAL, :attemptKey, :ipAddress, 1, SYSTIMESTAMP, SYSTIMESTAMP, SYSTIMESTAMP
             )`,
            { attemptKey, ipAddress }
          );
        } else {
          const nextCount = attemptRow.FAILURE_COUNT + 1;
          await conn.execute(
            `UPDATE MYR_LOGIN_ATTEMPTS
             SET FAILURE_COUNT = :nextCount,
                 LAST_ATTEMPT_AT = SYSTIMESTAMP,
                 BLOCKED_UNTIL = CASE WHEN :nextCount >= :maxFail THEN SYSTIMESTAMP + INTERVAL '10' MINUTE ELSE BLOCKED_UNTIL END,
                 UPDATED_AT = SYSTIMESTAMP
             WHERE ATTEMPT_ID = :attemptId`,
            {
              nextCount,
              maxFail: MAX_LOGIN_FAILURES,
              attemptId: attemptRow.ATTEMPT_ID,
            }
          );
        }
      });

      throw new AppError(401, '아이디(또는 이메일) 또는 비밀번호가 올바르지 않습니다.', 'INVALID_CREDENTIALS');
    }

    if (member.MEMBER_STATUS === 'SUSPENDED') {
      throw new AppError(403, '이용이 정지된 계정입니다.', 'MEMBER_SUSPENDED');
    }

    // 3) 토큰 발급 및 세션 저장
    const accessToken = generateAccessToken(member);
    const refreshToken = generateRefreshToken(member.MEMBER_ID);
    const refreshTokenHash = hashToken(refreshToken);

    await withTransaction(async (conn) => {
      if (attemptRow) {
        await conn.execute(
          `UPDATE MYR_LOGIN_ATTEMPTS
           SET FAILURE_COUNT = 0, BLOCKED_UNTIL = NULL, UPDATED_AT = SYSTIMESTAMP
           WHERE ATTEMPT_ID = :attemptId`,
          { attemptId: attemptRow.ATTEMPT_ID }
        );
      }

      await conn.execute(
        `UPDATE MYR_MEMBERS
         SET LAST_LOGIN_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId`,
        { memberId: member.MEMBER_ID }
      );

      await conn.execute(
        `INSERT INTO MYR_LOGIN_SESSIONS (
           SESSION_ID, MEMBER_ID, REFRESH_TOKEN_HASH, DEVICE_INFO, IP_ADDRESS,
           REMEMBER_ME, CREATED_AT, LAST_ACCESSED_AT, EXPIRES_AT, ABSOLUTE_EXPIRES_AT
         ) VALUES (
           MYR_LOGIN_SESSIONS_SEQ.NEXTVAL, :memberId, :refreshTokenHash, :deviceInfo, :ipAddress,
           :rememberMe, SYSTIMESTAMP, SYSTIMESTAMP, SYSTIMESTAMP + INTERVAL '7' DAY, SYSTIMESTAMP + INTERVAL '30' DAY
         )`,
        {
          memberId: member.MEMBER_ID,
          refreshTokenHash,
          deviceInfo,
          ipAddress,
          rememberMe,
        }
      );
    });

    sendSuccess(res, {
      message: '로그인에 성공했습니다.',
      data: {
        accessToken,
        refreshToken,
        user: {
          userId: member.MEMBER_ID,
          loginId: member.LOGIN_ID,
          username: member.USERNAME,
          email: member.EMAIL,
          role: member.MEMBER_ROLE,
          memberStatus: member.MEMBER_STATUS,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 6. 현재 로그인한 내 정보 조회
 * GET /api/auth/me
 */
export async function getMe(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT MEMBER_ID, EMAIL, LOGIN_ID, USERNAME, PROFILE_IMAGE, BIO,
              PUBLIC_EMAIL, IS_PUBLIC_EMAIL, EMAIL_VERIFIED,
              MEMBER_ROLE, MEMBER_STATUS, CREATED_AT, LAST_LOGIN_AT
       FROM MYR_MEMBERS
       WHERE MEMBER_ID = :memberId`,
      { memberId: req.user.userId }
    );

    if (result.rows.length === 0) {
      throw new AppError(404, '회원 정보를 찾을 수 없습니다.');
    }

    sendSuccess(res, {
      message: '내 정보 조회 성공',
      data: toJson(result.rows[0]),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 7. 로그아웃 (세션 무효화)
 * POST /api/auth/logout
 */
export async function logout(req, res, next) {
  try {
    const refreshToken = req.body.refreshToken;
    if (refreshToken) {
      const refreshTokenHash = hashToken(refreshToken);
      await executeQuery(
        `UPDATE MYR_LOGIN_SESSIONS
         SET REVOKED_AT = SYSTIMESTAMP
         WHERE MEMBER_ID = :memberId
           AND REFRESH_TOKEN_HASH = :refreshTokenHash
           AND REVOKED_AT IS NULL`,
        { memberId: req.user.userId, refreshTokenHash },
        { autoCommit: true }
      );
    }

    sendSuccess(res, {
      message: '로그아웃되었습니다.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 8. 비로그인 비밀번호 재설정 (PASSWORD_RESET 이메일 인증 완료 후)
 * POST /api/auth/password-reset
 */
export async function resetPassword(req, res, next) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const newPassword = req.body.newPassword;

    if (!email || !newPassword || newPassword.length < 8) {
      throw new AppError(400, '이메일과 8자 이상의 새 비밀번호를 입력해 주세요.');
    }

    const verifCheck = await executeQuery(
      `SELECT VERIFICATION_ID
       FROM MYR_EMAIL_VERIFICATIONS
       WHERE LOWER(TRIM(EMAIL)) = :email
         AND VERIFICATION_TYPE = 'PASSWORD_RESET'
         AND IS_VERIFIED = 'Y'
         AND VERIFIED_AT >= SYSTIMESTAMP - INTERVAL '30' MINUTE`,
      { email }
    );

    if (verifCheck.rows.length === 0) {
      throw new AppError(400, '비밀번호 재설정용 이메일 인증을 먼저 완료해 주세요.');
    }

    const memberRes = await executeQuery(
      `SELECT MEMBER_ID, MEMBER_STATUS FROM MYR_MEMBERS WHERE LOWER(TRIM(EMAIL)) = :email`,
      { email }
    );
    if (memberRes.rows.length === 0 || memberRes.rows[0].MEMBER_STATUS === 'WITHDRAWN') {
      throw new AppError(404, '가입된 활성 회원 정보를 찾을 수 없습니다.');
    }

    const memberId = memberRes.rows[0].MEMBER_ID;
    const newHash = await bcrypt.hash(newPassword, 10);

    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE MYR_MEMBERS SET PASSWORD_HASH = :newHash, UPDATED_AT = SYSTIMESTAMP WHERE MEMBER_ID = :memberId`,
        { newHash, memberId }
      );
      await conn.execute(
        `UPDATE MYR_LOGIN_SESSIONS SET REVOKED_AT = SYSTIMESTAMP WHERE MEMBER_ID = :memberId AND REVOKED_AT IS NULL`,
        { memberId }
      );
    });

    sendSuccess(res, {
      message: '비밀번호가 성공적으로 재설정되었습니다. 새 비밀번호로 로그인해 주세요.',
    });
  } catch (err) {
    next(err);
  }
}
