import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach
} from 'vitest';

import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabaseLib from '../src/lib/supabase.js';

const AUTH = {
  Authorization: 'Bearer valid-token'
};

const ENDPOINT = '/api/posts/1/comments/10';

const EDIT_METHOD = 'put';

const updatedComment = {
  id: 10,
  post_id: 1,
  parent_id: null,
  content: 'Edited comment',
  author: {
    id: 'user-a',
    display_name: 'Minh'
  },
  created_at: '2026-12-01T00:00:00Z',
  edited_at: '2026-12-20T00:00:00Z'
};

const deletedComment = {
  id: 10,
  post_id: 1,
  status: 'DELETED'
};

describe('BE25 - Comment mutations', () => {
  let app;
  let rpc;
  let getUser;
  let userClient;

  beforeEach(() => {
    vi.restoreAllMocks();

    app = createApp();

    getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: 'user-a'
        }
      },
      error: null
    });

    rpc = vi.fn().mockResolvedValue({
      data: updatedComment,
      error: null
    });

    vi.spyOn(supabaseLib, 'getAnonClient')
      .mockReturnValue({
        auth: { getUser }
      });

    userClient = vi.spyOn(
      supabaseLib,
      'createUserClient'
    ).mockReturnValue({ rpc });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function edit(
    body = { content: 'Edited comment' },
    headers = AUTH,
    endpoint = ENDPOINT
  ) {
    return request(app)[EDIT_METHOD](endpoint)
      .set(headers)
      .send(body);
  }

  function remove(
    headers = AUTH,
    endpoint = ENDPOINT
  ) {
    return request(app)
      .delete(endpoint)
      .set(headers);
  }

  describe('Update comment', () => {

    it('returns 200 and calls update RPC', async () => {
      const res = await edit();

      expect(res.status).toBe(200);

      expect(res.body).toEqual({
        data: updatedComment
      });

      expect(userClient).toHaveBeenCalledWith(
        'valid-token'
      );

      expect(rpc).toHaveBeenCalledWith(
        'update_post_comment',
        {
          p_post_id: 1,
          p_comment_id: 10,
          p_content: 'Edited comment'
        }
      );
    });

    it('returns edited_at', async () => {
      const res = await edit();

      expect(res.status).toBe(200);

      expect(res.body.data.edited_at)
        .toBe(updatedComment.edited_at);
    });

    it('trims and sanitizes content', async () => {
      const res = await edit({
        content: '  <b>Edited comment</b>  '
      });

      expect(res.status).toBe(200);

      expect(rpc).toHaveBeenCalledWith(
        'update_post_comment',
        {
          p_post_id: 1,
          p_comment_id: 10,
          p_content: 'Edited comment'
        }
      );
    });

    it('ignores forged author and parent IDs', async () => {
      const res = await edit({
        content: 'Edited comment',
        author_id: 'user-b',
        user_id: 'user-b',
        parent_id: 999
      });

      expect(res.status).toBe(200);

      expect(rpc).toHaveBeenCalledWith(
        'update_post_comment',
        {
          p_post_id: 1,
          p_comment_id: 10,
          p_content: 'Edited comment'
        }
      );
    });

    it.each([
      {},
      { content: '' },
      { content: '   ' },
      { content: '<b></b>' },
      { content: null },
      { content: 123 },
      { content: 'a'.repeat(2001) }
    ])('rejects invalid content: %j', async body => {
      const res = await edit(body);

      expect(res.status).toBe(400);

      expect(res.body.error.code)
        .toBe('VALIDATION_ERROR');

      expect(rpc).not.toHaveBeenCalled();
    });

    it('returns 401 without a token', async () => {
      const res = await edit(
        { content: 'Edited comment' },
        {}
      );

      expect(res.status).toBe(401);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('returns 401 for an invalid token', async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid token' }
      });

      const res = await edit();

      expect(res.status).toBe(401);
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  describe('Delete comment', () => {

    it('returns 200 and calls delete RPC', async () => {
      rpc.mockResolvedValue({
        data: deletedComment,
        error: null
      });

      const res = await remove();

      expect(res.status).toBe(200);

      expect(res.body).toEqual({
        data: deletedComment
      });

      expect(userClient).toHaveBeenCalledWith(
        'valid-token'
      );

      expect(rpc).toHaveBeenCalledWith(
        'delete_post_comment',
        {
          p_post_id: 1,
          p_comment_id: 10
        }
      );
    });

    it('returns 401 without a token', async () => {
      const res = await remove({});

      expect(res.status).toBe(401);
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  describe.each(['update', 'delete'])(
    '%s comment errors',
    action => {
      const send = () =>
        action === 'update' ? edit() : remove();

      it.each([
        ['ERR_FORBIDDEN', 403, 'FORBIDDEN'],
        ['ERR_COMMENT_NOT_FOUND', 404, 'NOT_FOUND'],
        ['ERR_POST_NOT_FOUND', 404, 'NOT_FOUND'],
        ['ERR_PROFILE_NOT_FOUND', 409, 'PROFILE_NOT_FOUND'],
        ['ERR_UNAUTHORIZED', 401, 'UNAUTHORIZED'],
        ['ERR_VALIDATION', 400, 'VALIDATION_ERROR']
      ])(
        'maps %s to HTTP %i',
        async (message, status, code) => {
          rpc.mockResolvedValue({
            data: null,
            error: { message }
          });

          const res = await send();

          expect(res.status).toBe(status);
          expect(res.body.error.code).toBe(code);
        }
      );

      it.each([
        '/api/posts/1/comments/abc',
        '/api/posts/1/comments/0',
        '/api/posts/1/comments/-1',
        '/api/posts/abc/comments/10'
      ])('rejects invalid IDs: %s', async endpoint => {
        const res = action === 'update'
          ? await edit(
              { content: 'Edited comment' },
              AUTH,
              endpoint
            )
          : await remove(AUTH, endpoint);

        expect(res.status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
      });

      it('returns 500 for unknown database errors', async () => {
        vi.spyOn(console, 'error')
          .mockImplementation(() => {});

        rpc.mockResolvedValue({
          data: null,
          error: { message: 'Database failure' }
        });

        const res = await send();

        expect(res.status).toBe(500);

        expect(res.body.error.code)
          .toBe('INTERNAL_ERROR');
      });
    }
  );
});