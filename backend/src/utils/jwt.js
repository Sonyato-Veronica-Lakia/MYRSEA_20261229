//5개 필드(userId, loginId, username, role, memberStatus)로 Access Token을 생성하고,
//DB 세션 저장용 Refresh Token 해시를 생성합니다.

import jwt from 'jsonwebtoken';
import crypto from 'crypto';

/**
 * JWT Access Token 발급
 */
export function generateAccessToken(member) {
  const payload = {
    userId: member.MEMBER_ID,
    loginId: member.LOGIN_ID,
    username: member.USERNAME,
    role: member.MEMBER_ROLE,
    memberStatus: member.MEMBER_STATUS,
  };

  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
  });
}

/**
 * Refresh Token 발급
 */
export function generateRefreshToken(memberId) {
  return jwt.sign({ userId: memberId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
}

/**
 * DB 저장용 토큰 SHA-256 해시 변환
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
