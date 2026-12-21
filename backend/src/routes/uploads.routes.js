import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { parseSingleFileUpload } from '../middleware/multipart.js';
import {
  uploadAvatarHandler,
  uploadPostMediaHandler
} from '../controllers/uploads.controller.js';
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '../utils/mediaValidation.js';

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export const uploadsRouter = Router();

uploadsRouter.post(
  '/avatar',
  requireAuth,
  parseSingleFileUpload({
    fieldName: 'file',
    maxBytes: MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES,
    tooLargeMessage: 'Ảnh vượt quá dung lượng tối đa 5 MB'
  }),
  uploadAvatarHandler
);

uploadsRouter.post(
  '/media',
  requireAuth,
  parseSingleFileUpload({
    fieldName: 'file',
    maxBytes: MAX_VIDEO_BYTES + MULTIPART_OVERHEAD_BYTES,
    tooLargeMessage: 'Tệp vượt quá dung lượng tối đa 25 MB'
  }),
  uploadPostMediaHandler
);
