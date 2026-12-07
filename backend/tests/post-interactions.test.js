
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

const USER_ID = 'user-test-123';
const POST_ID = 1;

describe('US16 - Post interactions', () => {
  let app;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('FRONTEND_URL', 'http://localhost:5173');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app = createApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  // ==========================================
  // MOCK AUTHENTICATION
  // ==========================================

  function mockAuth() {
    const getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: USER_ID
        }
      },
      error: null
    });

    vi.spyOn(
      supabaseLib,
      'getAnonClient'
    ).mockReturnValue({
      auth: { getUser }
    });

    return getUser;
  }

  // ==========================================
  // MOCK SUPABASE RPC
  // ==========================================

  function mockRpc(result) {
    const rpc = vi.fn().mockResolvedValue(result);

    const clientSpy = vi.spyOn(
      supabaseLib,
      'createUserClient'
    ).mockReturnValue({
      rpc
    });

    return { rpc, clientSpy };
  }

  // ==========================================
  // 1. AUTHENTICATION
  // ==========================================

  describe('Authentication', () => {

    it.each([
      ['put', '/api/posts/1/reaction'],
      ['post', '/api/posts/1/comments'],
      ['post', '/api/posts/1/share']
    ])(
      'Guest: %s %s returns 401',
      async (method, url) => {
        const { rpc, clientSpy } = mockRpc({
          data: {},
          error: null
        });

        const res = await request(app)[method](url);

        expect(res.status).toBe(401);

        expect(res.body.error.code)
          .toBe('UNAUTHORIZED');

        expect(clientSpy).not.toHaveBeenCalled();
        expect(rpc).not.toHaveBeenCalled();
      }
    );

    it('Rejects invalid token format', async () => {
      const { rpc } = mockRpc({
        data: {},
        error: null
      });

      const res = await request(app)
        .put('/api/posts/1/reaction')
        .set('Authorization', 'invalid-token')
        .send({ value: 'like' });

      expect(res.status).toBe(401);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Rejects expired token', async () => {
      vi.spyOn(
        supabaseLib,
        'getAnonClient'
      ).mockReturnValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Token expired' }
          })
        }
      });

      const { rpc } = mockRpc({
        data: {},
        error: null
      });

      const res = await request(app)
        .put('/api/posts/1/reaction')
        .set(AUTH)
        .send({ value: 'like' });

      expect(res.status).toBe(401);
      expect(rpc).not.toHaveBeenCalled();
    });

    it('Rejects inactive account', async () => {
      mockAuth();

      mockRpc({
        data: null,
        error: {
          message: 'ERR_FORBIDDEN'
        }
      });

      const res = await request(app)
        .put('/api/posts/1/reaction')
        .set(AUTH)
        .send({ value: 'like' });

      expect(res.status).toBe(403);

      expect(res.body.error.code)
        .toBe('FORBIDDEN');
    });
  });

  // ==========================================
  // 2. REACTIONS
  // ==========================================

  describe('PUT /api/posts/:id/reaction', () => {

    it('Adds a Like successfully', async () => {
      const getUser = mockAuth();

      const { rpc, clientSpy } = mockRpc({
        data: {
          my_reaction: 'like',
          like_count: 1
        },
        error: null
      });

      const res = await request(app)
        .put('/api/posts/1/reaction')
        .set(AUTH)
        .send({
          value: 'like'
        });

      expect(res.status).toBe(200);

      expect(res.body).toEqual({
        data: {
          my_reaction: 'like',
          like_count: 1
        }
      });

      expect(getUser).toHaveBeenCalledWith(
        'valid-token'
      );

      expect(clientSpy).toHaveBeenCalledWith(
        'valid-token'
      );

      expect(rpc).toHaveBeenCalledWith(
        'set_post_reaction',
        {
          p_post_id: POST_ID,
          p_liked: true
        }
      );
    });

    it('Repeated Like requests send the same state',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {
            my_reaction: 'like',
            like_count: 1
          },
          error: null
        });

        for (let i = 0; i < 3; i++) {
          const res = await request(app)
            .put('/api/posts/1/reaction')
            .set(AUTH)
            .send({ value: 'like' });

          expect(res.status).toBe(200);
          expect(res.body.data.like_count).toBe(1);
          expect(res.body.data.my_reaction)
            .toBe('like');
        }

        expect(rpc).toHaveBeenCalledTimes(3);

        for (const call of rpc.mock.calls) {
          expect(call).toEqual([
            'set_post_reaction',
            {
              p_post_id: POST_ID,
              p_liked: true
            }
          ]);
        }
      }
    );

    it('Removes a Like successfully', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: {
          my_reaction: null,
          like_count: 0
        },
        error: null
      });

      const res = await request(app)
        .put('/api/posts/1/reaction')
        .set(AUTH)
        .send({
          value: null
        });

      expect(res.status).toBe(200);

      expect(res.body.data.my_reaction)
        .toBeNull();

      expect(res.body.data.like_count)
        .toBe(0);

      expect(rpc).toHaveBeenCalledWith(
        'set_post_reaction',
        {
          p_post_id: POST_ID,
          p_liked: false
        }
      );
    });

    it('Repeated unlike requests send false',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {
            my_reaction: null,
            like_count: 0
          },
          error: null
        });

        for (let i = 0; i < 2; i++) {
          const res = await request(app)
            .put('/api/posts/1/reaction')
            .set(AUTH)
            .send({ value: null });

          expect(res.status).toBe(200);
          expect(res.body.data.like_count).toBe(0);
        }

        expect(rpc).toHaveBeenCalledTimes(2);

        for (const call of rpc.mock.calls) {
          expect(call).toEqual([
            'set_post_reaction',
            {
              p_post_id: POST_ID,
              p_liked: false
            }
          ]);
        }
      }
    );

    it.each([
      { value: 'dislike' },
      { value: true },
      { value: false },
      { value: 'LOVE' },
      { value: '' },
      {}
    ])(
      'Rejects invalid reaction: %j',
      async body => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {},
          error: null
        });

        const res = await request(app)
          .put('/api/posts/1/reaction')
          .set(AUTH)
          .send(body);

        expect(res.status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
      }
    );

    it.each(['abc', '0', '-1', '1.5'])(
      'Rejects invalid post ID: %s',
      async id => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {},
          error: null
        });

        const res = await request(app)
          .put(`/api/posts/${id}/reaction`)
          .set(AUTH)
          .send({ value: 'like' });

        expect(res.status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
      }
    );

    it('Does not accept a forged user ID',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {
            my_reaction: 'like',
            like_count: 1
          },
          error: null
        });

        const res = await request(app)
          .put('/api/posts/1/reaction')
          .set(AUTH)
          .send({
            value: 'like',
            user_id: 'fake-user-id'
          });

        expect(res.status).toBe(200);

        expect(rpc).toHaveBeenCalledWith(
          'set_post_reaction',
          {
            p_post_id: POST_ID,
            p_liked: true
          }
        );
      }
    );
  });

  // ==========================================
  // 3. COMMENTS
  // ==========================================

  describe('POST /api/posts/:id/comments', () => {

    const COMMENT = {
      id: 25,
      post_id: POST_ID,
      content: 'Món này ngon quá!',
      author: {
        id: USER_ID,
        display_name: 'Test US16'
      },
      created_at: '2026-12-07T10:00:00Z',
      edited_at: null
    };

    it('Creates a comment successfully',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: COMMENT,
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send({
            content: 'Món này ngon quá!'
          });

        expect(res.status).toBe(201);

        expect(res.body).toEqual({
          data: COMMENT
        });

        expect(rpc).toHaveBeenCalledWith(
          'create_post_comment',
          {
            p_post_id: POST_ID,
            p_content: 'Món này ngon quá!'
          }
        );
      }
    );

    it('Removes leading and trailing whitespace',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: COMMENT,
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send({
            content: '   Món này ngon quá!   '
          });

        expect(res.status).toBe(201);

        expect(rpc).toHaveBeenCalledWith(
          'create_post_comment',
          {
            p_post_id: POST_ID,
            p_content: 'Món này ngon quá!'
          }
        );
      }
    );

    it('Removes HTML tags from comment',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: COMMENT,
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send({
            content: '<b>Món này ngon quá!</b>'
          });

        expect(res.status).toBe(201);

        expect(rpc).toHaveBeenCalledWith(
          'create_post_comment',
          {
            p_post_id: POST_ID,
            p_content: 'Món này ngon quá!'
          }
        );
      }
    );

    it.each([
      { content: '' },
      { content: '   ' },
      { content: '\n\t' },
      { content: '<b></b>' },
      { content: null },
      { content: 123 },
      { content: 'a'.repeat(2001) },
      {}
    ])(
      'Rejects invalid comment body',
      async body => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {},
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send(body);

        expect(res.status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
      }
    );

    it('Ignores forged author ID', async () => {
      mockAuth();

      const { rpc } = mockRpc({
        data: COMMENT,
        error: null
      });

      const res = await request(app)
        .post('/api/posts/1/comments')
        .set(AUTH)
        .send({
          content: 'Món này ngon quá!',
          author_id: 'fake-author',
          user_id: 'fake-user'
        });

      expect(res.status).toBe(201);

      expect(rpc).toHaveBeenCalledWith(
        'create_post_comment',
        {
          p_post_id: POST_ID,
          p_content: 'Món này ngon quá!'
        }
      );

      expect(res.body.data.author.id)
        .toBe(USER_ID);
    });
  });

  // ==========================================
  // 4. SHARE POST
  // ==========================================

  describe('POST /api/posts/:id/share', () => {

    it('Returns a valid frontend share URL',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {
            post_id: POST_ID,
            share_count: 1
          },
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/share')
          .set(AUTH);

        expect(res.status).toBe(200);

        expect(res.body).toEqual({
          data: {
            post_id: POST_ID,
            share_count: 1,
            share_url: 'http://localhost:5173/posts/1'
          }
        });

        expect(rpc).toHaveBeenCalledWith(
          'share_public_post',
          {
            p_post_id: POST_ID
          }
        );
      }
    );

    it('Returns updated share count',
      async () => {
        mockAuth();

        const { rpc } = mockRpc({
          data: {
            post_id: POST_ID,
            share_count: 2
          },
          error: null
        });

        rpc.mockResolvedValueOnce({
          data: {
            post_id: POST_ID,
            share_count: 1
          },
          error: null
        });

        const first = await request(app)
          .post('/api/posts/1/share')
          .set(AUTH);

        const second = await request(app)
          .post('/api/posts/1/share')
          .set(AUTH);

        expect(first.status).toBe(200);
        expect(second.status).toBe(200);

        expect(first.body.data.share_count)
          .toBe(1);

        expect(second.body.data.share_count)
          .toBe(2);

        expect(rpc).toHaveBeenCalledTimes(2);
      }
    );

    it('Uses configured frontend URL',
      async () => {
        vi.stubEnv(
          'FRONTEND_URL',
          'https://frontend.example.com'
        );

        mockAuth();

        mockRpc({
          data: {
            post_id: POST_ID,
            share_count: 1
          },
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/share')
          .set(AUTH);

        expect(res.status).toBe(200);

        expect(res.body.data.share_url).toBe(
          'https://frontend.example.com/posts/1'
        );
      }
    );
  });

  // ==========================================
  // 5. ERROR HANDLING
  // ==========================================

  describe('Error handling', () => {

    it.each([
      [
        'put',
        '/api/posts/999/reaction',
        { value: 'like' }
      ],
      [
        'post',
        '/api/posts/999/comments',
        { content: 'Test' }
      ],
      [
        'post',
        '/api/posts/999/share',
        {}
      ]
    ])(
      'Unavailable post: %s %s returns 404',
      async (method, url, body) => {
        mockAuth();

        mockRpc({
          data: null,
          error: {
            message: 'ERR_POST_NOT_FOUND'
          }
        });

        const res = await request(app)[method](url)
          .set(AUTH)
          .send(body);

        expect(res.status).toBe(404);

        expect(res.body.error.code)
          .toBe('NOT_FOUND');
      }
    );

    it('Maps RPC validation error to 400',
      async () => {
        mockAuth();

        mockRpc({
          data: null,
          error: {
            message: 'ERR_VALIDATION'
          }
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send({
            content: 'Test'
          });

        expect(res.status).toBe(400);

        expect(res.body.error.code)
          .toBe('VALIDATION_ERROR');
      }
    );

    it('Maps RPC unauthorized error to 401',
      async () => {
        mockAuth();

        mockRpc({
          data: null,
          error: {
            message: 'ERR_UNAUTHORIZED'
          }
        });

        const res = await request(app)
          .put('/api/posts/1/reaction')
          .set(AUTH)
          .send({
            value: 'like'
          });

        expect(res.status).toBe(401);

        expect(res.body.error.code)
          .toBe('UNAUTHORIZED');
      }
    );

    it('Does not expose internal database errors',
      async () => {
        mockAuth();

        mockRpc({
          data: null,
          error: {
            message: 'Sensitive internal database details'
          }
        });

        const res = await request(app)
          .post('/api/posts/1/comments')
          .set(AUTH)
          .send({
            content: 'Test'
          });

        expect(res.status).toBe(500);

        expect(res.body.error.code)
          .toBe('INTERNAL_ERROR');

        expect(JSON.stringify(res.body))
          .not.toContain(
            'Sensitive internal database details'
          );
      }
    );

    it('Handles missing RPC response',
      async () => {
        mockAuth();

        mockRpc({
          data: null,
          error: null
        });

        const res = await request(app)
          .post('/api/posts/1/share')
          .set(AUTH);

        expect(res.status).toBe(500);

        expect(res.body.error.code)
          .toBe('INTERNAL_ERROR');
      }
    );
  });
});
