//활성 카테고리 조회, 이메일 인증번호 발송·검증, 회원가입(관심 카테고리 최대 5개 트랜잭션 저장)을 담당합니다.

import bcrypt from 'bcrypt';
import oracledb from 'oracledb';
import { executeQuery, withTransaction } from '../config/db.js';
import { toJson } from '../utils/dbHelper.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const SALT_ROUNDS = 10;

/**
 * 1. 활성 공통 카테고리 목록 조회
 * GET /api/auth/categories
 */
export async function getActiveCategories(req, res, next) {
  try {
    const result = await executeQuery(
      `SELECT CATEGORY_ID, CATEGORY_CODE, CATEGORY_NAME, CATEGORY_ORDER
       FROM MYR_CATEGORIES
       WHERE IS_ACTIVE = 'Y'
       ORDER BY CATEGORY_ORDER ASC`
    );

    sendSuccess(res, {
      message: '활성 카테고리 목록 조회 성공',
      data: toJson(result.rows),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. 이메일 인증번호 발송
 * POST /api/auth/email/send
 */
export async function sendEmailVerification(req, res, next) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const verificationType = req.body.verificationType || 'SIGNUP';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError(400, '유효한 이메일 주소를 입력해 주세요.', 'INVALID_EMAIL');
    }
    if (!['SIGNUP', 'PASSWORD_RESET'].includes(verificationType)) {
      throw new AppError(400, '올바르지 않은 인증 유형입니다.', 'INVALID_VERIFICATION_TYPE');
    }

    if (verificationType === 'SIGNUP') {
      const existing = await executeQuery(
        `SELECT MEMBER_ID FROM MYR_MEMBERS WHERE LOWER(TRIM(EMAIL)) = :email`,
        { email }
      );
      if (existing.rows.length > 0) {
        throw new AppError(409, '이미 가입된 이메일 주소입니다.', 'EMAIL_ALREADY_EXISTS');
      }
    }

    const rawCode = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(rawCode, SALT_ROUNDS);

    await withTransaction(async (conn) => {
      await conn.execute(
        `DELETE FROM MYR_EMAIL_VERIFICATIONS
         WHERE LOWER(TRIM(EMAIL)) = :email
           AND VERIFICATION_TYPE = :verificationType
           AND IS_VERIFIED = 'N'`,
        { email, verificationType }
      );

      await conn.execute(
        `INSERT INTO MYR_EMAIL_VERIFICATIONS (
           VERIFICATION_ID, EMAIL, VERIFICATION_CODE_HASH, VERIFICATION_TYPE,
           IS_VERIFIED, ATTEMPT_COUNT, RESEND_COUNT, CREATED_AT, EXPIRES_AT, LAST_SENT_AT
         ) VALUES (
           MYR_EMAIL_VERIFICATIONS_SEQ.NEXTVAL, :email, :codeHash, :verificationType,
           'N', 0, 0, SYSTIMESTAMP, SYSTIMESTAMP + INTERVAL '10' MINUTE, SYSTIMESTAMP
         )`,
        { email, codeHash, verificationType }
      );
    });

    const responseData = { email, expiresInMinutes: 10 };
    if (process.env.NODE_ENV !== 'production') {
      responseData.devCode = rawCode;
      console.log(`[DEV Email Verification] ${email} -> ${rawCode}`);
    }

    sendSuccess(res, {
      statusCode: 201,
      message: '이메일 인증번호가 발송되었습니다.',
      data: responseData,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. 이메일 인증번호 검증
 * POST /api/auth/email/verify
 */
export async function verifyEmailCode(req, res, next) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const code = String(req.body.code || '').trim();
    const verificationType = req.body.verificationType || 'SIGNUP';

    if (!email || !code) {
      throw new AppError(400, '이메일과 인증번호를 모두 입력해 주세요.');
    }

    const result = await executeQuery(
      `SELECT VERIFICATION_ID, VERIFICATION_CODE_HASH, ATTEMPT_COUNT,
              CASE WHEN EXPIRES_AT < SYSTIMESTAMP THEN 'Y' ELSE 'N' END AS IS_EXPIRED
       FROM MYR_EMAIL_VERIFICATIONS
       WHERE LOWER(TRIM(EMAIL)) = :email
         AND VERIFICATION_TYPE = :verificationType
         AND IS_VERIFIED = 'N'`,
      { email, verificationType }
    );

    if (result.rows.length === 0) {
      throw new AppError(404, '진행 중인 이메일 인증 내역이 없습니다. 인증번호를 다시 요청해 주세요.');
    }

    const record = result.rows[0];
    if (record.IS_EXPIRED === 'Y') {
      throw new AppError(400, '인증번호 유효시간이 만료되었습니다. 다시 요청해 주세요.', 'VERIFICATION_EXPIRED');
    }
    if (record.ATTEMPT_COUNT >= 5) {
      throw new AppError(429, '인증 시도 횟수를 초과했습니다. 인증번호를 다시 요청해 주세요.', 'TOO_MANY_ATTEMPTS');
    }

    const isMatch = await bcrypt.compare(code, record.VERIFICATION_CODE_HASH);
    if (!isMatch) {
      await executeQuery(
        `UPDATE MYR_EMAIL_VERIFICATIONS
         SET ATTEMPT_COUNT = ATTEMPT_COUNT + 1
         WHERE VERIFICATION_ID = :verificationId`,
        { verificationId: record.VERIFICATION_ID },
        { autoCommit: true }
      );
      throw new AppError(400, '인증번호가 일치하지 않습니다.', 'INVALID_CODE');
    }

    await executeQuery(
      `UPDATE MYR_EMAIL_VERIFICATIONS
       SET IS_VERIFIED = 'Y',
           VERIFIED_AT = SYSTIMESTAMP
       WHERE VERIFICATION_ID = :verificationId`,
      { verificationId: record.VERIFICATION_ID },
      { autoCommit: true }
    );

    sendSuccess(res, {
      message: '이메일 인증이 완료되었습니다.',
      data: { email, verified: true },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. 회원가입
 * POST /api/auth/signup
 */
export async function signup(req, res, next) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const loginId = req.body.loginId?.trim();
    const username = req.body.username?.trim();
    const password = req.body.password;
    const interestCategoryIds = Array.isArray(req.body.interestCategoryIds)
      ? [...new Set(req.body.interestCategoryIds.map(Number))]
      : [];

    if (!email || !loginId || !username || !password) {
      throw new AppError(400, '이메일, 아이디, 닉네임, 비밀번호는 필수 입력 항목입니다.');
    }
    if (!/^[a-zA-Z0-9_]{4,30}$/.test(loginId)) {
      throw new AppError(400, '로그인 아이디는 영문, 숫자, 밑줄(_) 조합 4~30자여야 합니다.');
    }
    if (username.length < 2 || username.length > 50) {
      throw new AppError(400, '닉네임은 2~50자 사이로 입력해 주세요.');
    }
    if (password.length < 8) {
      throw new AppError(400, '비밀번호는 최소 8자 이상이어야 합니다.');
    }
    if (interestCategoryIds.length > 5) {
      throw new AppError(400, '관심 카테고리는 최대 5개까지 선택할 수 있습니다.');
    }

    const verifCheck = await executeQuery(
      `SELECT VERIFICATION_ID
       FROM MYR_EMAIL_VERIFICATIONS
       WHERE LOWER(TRIM(EMAIL)) = :email
         AND VERIFICATION_TYPE = 'SIGNUP'
         AND IS_VERIFIED = 'Y'
         AND VERIFIED_AT >= SYSTIMESTAMP - INTERVAL '30' MINUTE
       ORDER BY VERIFIED_AT DESC`,
      { email }
    );

    if (verifCheck.rows.length === 0) {
      throw new AppError(400, '이메일 인증을 먼저 완료해 주세요.', 'EMAIL_NOT_VERIFIED');
    }

    const dupLoginId = await executeQuery(
      `SELECT MEMBER_ID FROM MYR_MEMBERS WHERE LOWER(TRIM(LOGIN_ID)) = LOWER(:loginId)`,
      { loginId }
    );
    if (dupLoginId.rows.length > 0) {
      throw new AppError(409, '이미 사용 중인 로그인 아이디입니다.', 'LOGIN_ID_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const createdMemberId = await withTransaction(async (conn) => {
      if (interestCategoryIds.length > 0) {
        const activeCats = await conn.execute(
          `SELECT CATEGORY_ID FROM MYR_CATEGORIES WHERE IS_ACTIVE = 'Y'`
        );
        const validSet = new Set(activeCats.rows.map((r) => r.CATEGORY_ID));
        for (const catId of interestCategoryIds) {
          if (!validSet.has(catId)) {
            throw new AppError(400, `선택한 카테고리(ID: ${catId})가 존재하지 않거나 비활성 상태입니다.`);
          }
        }
      }

      const insertMemberResult = await conn.execute(
        `INSERT INTO MYR_MEMBERS (
           MEMBER_ID, EMAIL, PASSWORD_HASH, LOGIN_ID, USERNAME,
           IS_PUBLIC_EMAIL, EMAIL_VERIFIED, MEMBER_ROLE, MEMBER_STATUS,
           CREATED_AT, UPDATED_AT
         ) VALUES (
           MYR_MEMBERS_SEQ.NEXTVAL, :email, :passwordHash, :loginId, :username,
           'N', 'Y', 'USER', 'ACTIVE',
           SYSTIMESTAMP, SYSTIMESTAMP
         )
         RETURNING MEMBER_ID INTO :newMemberId`,
        {
          email,
          passwordHash,
          loginId,
          username,
          newMemberId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
      );

      const newMemberId = insertMemberResult.outBinds.newMemberId[0];

      for (const categoryId of interestCategoryIds) {
        await conn.execute(
          `INSERT INTO MYR_MEMBER_INTERESTS (MEMBER_ID, CATEGORY_ID, CREATED_AT)
           VALUES (:memberId, :categoryId, SYSTIMESTAMP)`,
          { memberId: newMemberId, categoryId }
        );
      }

      return newMemberId;
    });

    sendSuccess(res, {
      statusCode: 201,
      message: '회원가입이 완료되었습니다.',
      data: {
        memberId: createdMemberId,
        loginId,
        username,
        email,
      },
    });
  } catch (err) {
    next(err);
  }
}
