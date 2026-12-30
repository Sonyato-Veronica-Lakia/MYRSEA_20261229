//"JWT의 정보만 무조건 신뢰하지 않고 필요한 경우 DB의 최신 회원 상태를 확인한다. 
//MEMBER_ROLE과 MEMBER_STATUS는 서로 다른 개념이므로 하나의 status 필드로 합치지 않는다"
//을 준수하여, 토큰 검증 후 DB의 MYR_MEMBERS에서 최신 MEMBER_ROLE과 MEMBER_STATUS를 확인하는 미들웨어입니다.

import jwt from 'jsonwebtoken';
import { executeQuery } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

async function fetchActiveMember(memberId) {
  const result = await executeQuery(
    `SELECT MEMBER_ID, LOGIN_ID, USERNAME, MEMBER_ROLE, MEMBER_STATUS
     FROM MYR_MEMBERS
     WHERE MEMBER_ID = :memberId`,
    { memberId }
  );

  if (result.rows.length === 0) {
    throw new AppError(401, '존재하지 않는 회원입니다.', 'MEMBER_NOT_FOUND');
  }

  const member = result.rows[0];
  if (member.MEMBER_STATUS === 'SUSPENDED') {
    throw new AppError(403, '이용이 정지된 계정입니다.', 'MEMBER_SUSPENDED');
  }
  if (member.MEMBER_STATUS === 'WITHDRAWN') {
    throw new AppError(401, '탈퇴 처리된 계정입니다.', 'MEMBER_WITHDRAWN');
  }

  return {
    userId: member.MEMBER_ID,
    loginId: member.LOGIN_ID,
    username: member.USERNAME,
    role: member.MEMBER_ROLE,
    memberStatus: member.MEMBER_STATUS,
  };
}

/**
 * 비회원 허용 라우트용: 유효한 토큰이 있으면 req.user 설정, 없으면 req.user = null
 */
export async function optionalAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = await fetchActiveMember(decoded.userId);
    return next();
  } catch (err) {
    // 비회원 허용 API에서는 만료/오류 토큰이라도 비회원으로 처리하거나 명확히 안내
    req.user = null;
    return next();
  }
}

/**
 * 회원 전용 라우트용: 유효한 토큰 및 DB상 ACTIVE 상태 필수
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, '로그인이 필요한 서비스입니다.', 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = await fetchActiveMember(decoded.userId);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * 관리자 전용 라우트용: requireAuth 통과 후 role === 'ADMIN' 검증
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return next(new AppError(403, '관리자 권한이 필요합니다.', 'FORBIDDEN_ADMIN'));
  }
  return next();
}
