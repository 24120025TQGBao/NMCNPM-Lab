
import { Router } from 'express';

import {
  getPostsHandler,
  getPostByIdHandler,
  createPostHandler,
  setReactionHandler,
  createCommentHandler,
  sharePostHandler
} from '../controllers/posts.controller.js';

import { requireAuth } from '../middleware/auth.js';

export const postsRouter = Router();

// Xem danh sách bài công khai
postsRouter.get('/', getPostsHandler);

// Xem chi tiết bài công khai
postsRouter.get('/:id', getPostByIdHandler);

// Tạo bài viết
postsRouter.post('/', requireAuth, createPostHandler);

// Thêm hoặc bỏ Like
postsRouter.put(
  '/:id/reaction',
  requireAuth,
  setReactionHandler
);

// Thêm bình luận
postsRouter.post(
  '/:id/comments',
  requireAuth,
  createCommentHandler
);

// Chia sẻ bài viết
postsRouter.post(
  '/:id/share',
  requireAuth,
  sharePostHandler
);
