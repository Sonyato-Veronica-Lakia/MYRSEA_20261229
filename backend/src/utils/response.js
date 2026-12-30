//모든 API의 정상 응답 형식을 { success: true, message, data }로 통일합니다.

export function sendSuccess(res, { statusCode = 200, message = '요청이 처리되었습니다.', data = null } = {}) {
  const payload = {
    success: true,
    message,
  };

  if (data !== null) {
    payload.data = data;
  }

  return res.status(statusCode).json(payload);
}
