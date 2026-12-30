//아카이브 에디터 전용 단일 이미지 업로드 미들웨어

import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { AppError } from '../utils/AppError.js';

const ARCHIVE_UPLOAD_DIR = path.resolve('uploads', 'archive');

if (!fs.existsSync(ARCHIVE_UPLOAD_DIR)) {
  fs.mkdirSync(ARCHIVE_UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, ARCHIVE_UPLOAD_DIR);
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
    files: 1,
  },
});

export function uploadArchiveInlineImage(req, res, next) {
  const handler = upload.single('image');
  handler(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(400, '이미지 파일 크기는 최대 5MB까지 허용됩니다.', 'FILE_TOO_LARGE'));
      }
      return next(new AppError(400, `이미지 업로드 오류: ${err.message}`));
    }
    return next(err);
  });
}
