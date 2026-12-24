import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from '../lib/db.js';
import { authRequired } from '../lib/auth.js';
import { ApiError, randomToken, route } from '../lib/util.js';

const uploadDir = path.join(SERVER_ROOT, 'data', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const allowed = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = allowed.get(file.mimetype) || '.bin';
    cb(null, `${Date.now()}-${randomToken(6)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!allowed.has(file.mimetype)) return cb(new ApiError(400, '仅支持 JPG / PNG / WebP / GIF 图片'));
    return cb(null, true);
  },
});

const router = Router();

router.post('/avatar', authRequired, (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error) {
      if (error instanceof ApiError) return next(error);
      if (error.code === 'LIMIT_FILE_SIZE') return next(new ApiError(400, '图片不能超过 2MB'));
      return next(new ApiError(400, error.message || '上传失败'));
    }
    if (!req.file) return next(new ApiError(400, '请选择图片文件'));
    return res.json({ url: `/uploads/${req.file.filename}` });
  });
});

export default router;
