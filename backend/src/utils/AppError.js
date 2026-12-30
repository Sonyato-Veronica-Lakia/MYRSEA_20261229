//컨트롤러나 서비스에서 의도된 검증 실패/권한 오류를 발생시킬 때 사용하는 커스텀 에러 클래스입니다.

export class AppError extends Error {
  constructor(statusCode, message, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
