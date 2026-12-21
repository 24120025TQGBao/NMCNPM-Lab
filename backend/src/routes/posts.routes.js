import { Router } from 'express';

import {
  getPostsHandler,
  getPostByIdHandler,
  createPostHandler,
  setReactionHandler,
  getCommentsHandler,
  createCommentHandler,
  sharePostHandler,
  searchPostsHandler,
  updateCommentHandler,
deleteCommentHandler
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
postsRouter.get(
  '/search', 
  searchPostsHandler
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


// Sửa bình luận của mình.
postsRouter.put(
  '/:id/comments/:commentId',
  requireAuth,
  updateCommentHandler
);

// Xóa bình luận của mình.
postsRouter.delete(
  '/:id/comments/:commentId',
  requireAuth,
  deleteCommentHandler
);
