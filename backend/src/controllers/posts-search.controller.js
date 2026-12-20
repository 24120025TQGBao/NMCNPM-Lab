import {
  searchPostsQuerySchema
} from '../schemas/posts-search.schema.js';

import {
  searchPosts
} from '../services/posts-search.service.js';

export async function searchPostsHandler(req, res, next) {
  try {
    const query = searchPostsQuerySchema.parse(req.query);
    const result = await searchPosts(query);

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}