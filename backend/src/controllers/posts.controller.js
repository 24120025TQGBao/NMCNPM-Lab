import * as postsService from '../services/posts.service.js';
import {
  listPostsQuerySchema,
  postIdParamSchema,
  createPostSchema,
  setReactionSchema,
  createCommentSchema
} from '../schemas/posts.schema.js';

export async function getPostsHandler(req, res, next) {
  try {
    const query = listPostsQuerySchema.parse(req.query);
    const result = await postsService.listPosts(query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getPostByIdHandler(req, res, next) {
  try {
    const { id } = postIdParamSchema.parse(req.params);
    const post = await postsService.getPostById(id);
    return res.status(200).json({ data: post });
  } catch (err) {
    return next(err);
  }
}

export async function createPostHandler(req, res, next) {
  try {
    const input = createPostSchema.parse(req.body);
    const { accessToken } = req.auth;

    const newPost = await postsService.createPost({ accessToken, input });

    return res.status(201).json({ data: newPost });
  } catch (err) {
    return next(err);
  }
}

export async function setReactionHandler(
  req,
  res,
  next
) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { value } =
      setReactionSchema.parse(req.body);

    const { accessToken } = req.auth;

    const result =
      await postsService.setPostReaction({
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

export async function createCommentHandler(
  req,
  res,
  next
) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { content } =
      createCommentSchema.parse(req.body);

    const { accessToken } = req.auth;

    const result =
      await postsService.createPostComment({
        accessToken,
        postId: id,
        content
      });

    return res.status(201).json({
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function sharePostHandler(
  req,
  res,
  next
) {
  try {
    const { id } =
      postIdParamSchema.parse(req.params);

    const { accessToken } = req.auth;

    const result =
      await postsService.sharePost({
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
