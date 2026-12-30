//허용된 확장자(JPG, JPEG, PNG, WEBP)와
//MIME Type, 5MB 크기, 최대 5장 제한을 검증하고 안전한 파일명으로 저장합니다.

import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { AppError } from '../utils/AppError.js';

const UPLOAD_DIR = path.resolve('uploads', 'posts');

// 업로드 디렉토리 자동 생성
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const randomName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, randomName);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new AppError(400, 'JPG, JPEG, PNG, WEBP 이미지 파일만 업로드할 수 있습니다.', 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 5,
  },
});

export function uploadPostImages(req, res, next) {
  const handler = upload.array('images', 5);
  handler(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(400, '이미지 파일 크기는 장당 최대 5MB까지 허용됩니다.', 'FILE_TOO_LARGE'));
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(new AppError(400, '게시물당 이미지는 최대 5장까지 첨부할 수 있습니다.', 'TOO_MANY_FILES'));
      }
      return next(new AppError(400, `파일 업로드 오류: ${err.message}`));
    }
    return next(err);
  });
}

export function removeUploadedFiles(files = []) {
  for (const file of files) {
    if (file?.path && fs.existsSync(file.path)) {
      try {
        fs.unlinkSync(file.path);
      } catch (e) {
        console.error('[Upload Cleanup Error]:', e);
      }
    }
  }
}
