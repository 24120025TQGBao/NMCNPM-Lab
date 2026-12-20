import * as postsService from '../services/posts.service.js';
import { hasPrimaryIngredient, primaryIngredientRequiredError } from '../utils/primaryIngredient.js';

import {
  listPostsQuerySchema,
  listCommentsQuerySchema,
  postIdParamSchema,
  createPostSchema,
  setReactionSchema,
  createCommentSchema,
  searchPostsQuerySchema,
  commentIdParamSchema,
  updateCommentSchema,
} from '../schemas/posts.schema.js';


// GET /api/posts
export async function getPostsHandler(req, res, next) {
  try {
    const query = listPostsQuerySchema.parse(req.query);

    const result = await postsService.listPosts(query);

    return res.status(200).json(result);

  } catch (err) {
    return next(err);
  }
}

// GET /api/posts/:id
export async function getPostByIdHandler(req, res, next) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const post = await postsService.getPostById(
      id,
      req.auth?.accessToken
    );

    // Không cache chung response chứa my_reaction.
    res.set('Cache-Control', 'private, no-store');
    res.vary('Authorization');

    return res.status(200).json({
      data: post
    });

  } catch (err) {
    return next(err);
  }
}

// POST /api/posts
export async function createPostHandler(req, res, next) {
  try {
    const input = createPostSchema.parse(req.body);
    if (!hasPrimaryIngredient(input.ingredients)) throw primaryIngredientRequiredError();
    const { accessToken } = req.auth;

    const newPost = await postsService.createPost({
      accessToken,
      input
    });

    return res.status(201).json({
      data: newPost
    });

  } catch (err) {
    return next(err);
  }
}

// PUT /api/posts/:id/reaction
export async function setReactionHandler(req, res, next) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { value } =
      setReactionSchema.parse(req.body);

    const { accessToken } = req.auth;

    const result = await postsService.setPostReaction({
      accessToken,
      postId: id,
      value
    });

    return res.status(200).json({
      data: result
    });

  } catch (err) {
    return next(err);
  }
}

// GET /api/posts/:id/comments
export async function getCommentsHandler(req, res, next) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const query =
      listCommentsQuerySchema.parse(req.query);

    const result = await postsService.listPostComments({
      postId: id,
      ...query
    });

    return res.status(200).json(result);

  } catch (err) {
    return next(err);
  }
}

// POST /api/posts/:id/comments
export async function createCommentHandler(req, res, next) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { content, parent_id } =
      createCommentSchema.parse(req.body);

    const { accessToken } = req.auth;

    const result = await postsService.createPostComment({
      accessToken,
      postId: id,
      content,
      parentId: parent_id ?? null
    });

    return res.status(201).json({
      data: result
    });

  } catch (err) {
    return next(err);
  }
}

// POST /api/posts/:id/share
export async function sharePostHandler(req, res, next) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { accessToken } = req.auth;

    const result = await postsService.sharePost({
      accessToken,
      postId: id
    });

    return res.status(200).json({
      data: result
    });

  } catch (err) {
    return next(err);
  }
}

// GET /api/posts/search
export async function searchPostsHandler(req, res, next) {
  try {
    const query = searchPostsQuerySchema.parse(req.query);
    const result = await postsService.searchPosts(query);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/posts/:id/comments/:commentId
export async function updateCommentHandler(req, res, next) {
  try {
    const { id, commentId } =
      commentIdParamSchema.parse(req.params);

    const { content } =
      updateCommentSchema.parse(req.body);

    const { accessToken } = req.auth;

    const result = await postsService.updatePostComment({
      accessToken,
      postId: id,
      commentId,
      content
    });

    return res.status(200).json({
      data: result
    });

  } catch (err) {
    return next(err);
  }
}

// DELETE /api/posts/:id/comments/:commentId
export async function deleteCommentHandler(req, res, next) {
  try {
    const { id, commentId } =
      commentIdParamSchema.parse(req.params);

    const { accessToken } = req.auth;

    const result = await postsService.deletePostComment({
      accessToken,
      postId: id,
      commentId
    });

    return res.status(200).json({
      data: result
    });

  } catch (err) {
    return next(err);
  }
}