import { Router } from 'express';

import {
  getPostsHandler,
  getPostByIdHandler,
  createPostHandler,
  updatePostHandler,
  deletePostHandler,
  setReactionHandler,
  getCommentsHandler,
  createCommentHandler,
  sharePostHandler
} from '../controllers/posts.controller.js';

import {
  requireAuth,
  optionalAuth
} from '../middleware/auth.js';

export const postsRouter = Router();

// Xem danh sách bài công khai.
postsRouter.get(
  '/',
  getPostsHandler
);

// Xem chi tiết bài công khai.
// Token không bắt buộc.
postsRouter.get(
  '/:id',
  optionalAuth,
  getPostByIdHandler
);

// Xem danh sách bình luận công khai.
postsRouter.get(
  '/:id/comments',
  getCommentsHandler
);

// Tạo bài viết.
postsRouter.post(
  '/',
  requireAuth,
  createPostHandler
);

postsRouter.put('/:id', requireAuth, updatePostHandler);
postsRouter.delete('/:id', requireAuth, deletePostHandler);

// Thêm hoặc bỏ Like.
postsRouter.put(
  '/:id/reaction',
  requireAuth,
  setReactionHandler
);

// Tạo bình luận hoặc trả lời bình luận.
postsRouter.post(
  '/:id/comments',
  requireAuth,
  createCommentHandler
);

// Chia sẻ bài viết.
postsRouter.post(
  '/:id/share',
  requireAuth,
  sharePostHandler
);
