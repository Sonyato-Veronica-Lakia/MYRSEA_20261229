//404 처리 및 전역 에러(커스텀 AppError, JWT 오류, Oracle ORA- 제약조건 위반)를 일관된 JSON 포맷으로 반환합니다.

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `요청하신 경로를 찾을 수 없습니다: ${req.method} ${req.originalUrl}`,
  });
}

export function globalErrorHandler(err, req, res, next) {
  console.error('[API Error]:', err);

  // 1) 커스텀 AppError 처리
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code || undefined,
      message: err.message,
    });
  }

  // 2) JWT 관련 오류 처리
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: '유효하지 않은 인증 토큰입니다.',
    });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_EXPIRED',
      message: '인증 토큰이 만료되었습니다.',
    });
  }

  // 3) Oracle DB 제약조건 및 데이터 오류 매핑
  if (err.errorNum) {
    switch (err.errorNum) {
      case 1: // ORA-00001: unique constraint violated
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_RESOURCE',
          message: '이미 존재하거나 중복된 데이터입니다.',
        });
      case 2290: // ORA-02290: check constraint violated
        return res.status(400).json({
          success: false,
          code: 'CHECK_CONSTRAINT_VIOLATED',
          message: '입력값이 허용된 형식이나 범위를 벗어났습니다.',
        });
      case 2291: // ORA-02291: integrity constraint violated - parent key not found
        return res.status(400).json({
          success: false,
          code: 'PARENT_NOT_FOUND',
          message: '참조하는 대상 데이터가 존재하지 않습니다.',
        });
      case 2292: // ORA-02292: integrity constraint violated - child record found
        return res.status(409).json({
          success: false,
          code: 'CHILD_RECORD_EXISTS',
          message: '연관된 하위 데이터가 존재하여 삭제할 수 없습니다.',
        });
      case 1400: // ORA-01400: cannot insert NULL into
        return res.status(400).json({
          success: false,
          code: 'REQUIRED_FIELD_MISSING',
          message: '필수 입력 항목이 누락되었습니다.',
        });
      default:
        break;
    }
  }

  // 4) 기타 예상치 못한 서버 내부 오류
  return res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production'
      ? '서버 내부 오류가 발생했습니다.'
      : err.message || '서버 내부 오류가 발생했습니다.',
  });
}
