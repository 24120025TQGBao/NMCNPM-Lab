import {
  afterEach, beforeEach, describe, expect, it, vi
} from 'vitest';

import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';
import { postEditTime } from './helpers/edit-time.js';

const auth = {
  Authorization: 'Bearer valid-token'
};

const comment = {
  id: 15,
  post_id: 1,
  parent_id: 14,
  content: 'Reply',
  author: {
    id: 'u1',
    display_name: 'Minh'
  },
  created_at: '2026-12-08T01:00:00Z'
};

let app;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  app = createApp();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function publicRpc(data, error = null) {
  const rpc = vi.fn().mockResolvedValue({
    data,
    error
  });

  vi.spyOn(supabase, 'getAnonClient')
    .mockReturnValue({ rpc, ...postEditTime() });

  return rpc;
}

function userRpc(data, error = null) {
  const getUser = vi.fn().mockResolvedValue({
    data: { user: { id: 'u1' } },
    error: null
  });

  const rpc = vi.fn().mockResolvedValue({
    data,
    error
  });

  vi.spyOn(supabase, 'getAnonClient')
    .mockReturnValue({
      auth: { getUser }
    });

  const client = vi.spyOn(supabase, 'createUserClient')
    .mockReturnValue({ rpc, ...postEditTime() });

  return { rpc, client, getUser };
}

describe('BE19 read comments', () => {
  it('Returns public flat page', async () => {
    const rpc = publicRpc({
      data: [comment],
      total: 4
    });

    const res = await request(app)
      .get('/api/posts/1/comments?page=2&limit=3');

    expect(res.status).toBe(200);

    expect(res.body).toEqual({
      data: [comment],
      meta: {
        page: 2,
        limit: 3,
        total: 4
      }
    });

    expect(rpc).toHaveBeenCalledWith(
      'get_public_post_comments',
      {
        p_post_id: 1,
        p_page: 2,
        p_limit: 3
      }
    );
  });

  it('Empty page returns 200', async () => {
    publicRpc({
      data: [],
      total: 0
    });

    const res = await request(app)
      .get('/api/posts/1/comments');

    expect(res.status).toBe(200);

    expect(res.body).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0
      }
    });
  });

  it('Unavailable post returns 404', async () => {
    publicRpc(null);

    const res = await request(app)
      .get('/api/posts/999/comments');

    expect(res.status).toBe(404);
  });

  it.each([
    '/api/posts/0/comments',
    '/api/posts/1/comments?page=0',
    '/api/posts/1/comments?limit=51'
  ])('Invalid request: %s', async url => {
    const rpc = publicRpc({});

    const res = await request(app).get(url);

    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('Hides internal SQL errors', async () => {
    publicRpc(null, {
      message: 'private sql details'
    });

    const res = await request(app)
      .get('/api/posts/1/comments');

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body))
      .not.toContain('private sql details');
  });
});

describe('BE19 reply', () => {
  it('Passes parent ID to RPC', async () => {
    const { rpc } = userRpc(comment);

    const res = await request(app)
      .post('/api/posts/1/comments')
      .set(auth)
      .send({
        content: 'Reply',
        parent_id: 14
      });

    expect(res.status).toBe(201);
    expect(res.body.data.parent_id).toBe(14);

    expect(rpc).toHaveBeenCalledWith(
      'create_post_comment',
      {
        p_post_id: 1,
        p_content: 'Reply',
        p_parent_id: 14
      }
    );
  });

  it.each([
    { content: 'Reply' },
    { content: 'Reply', parent_id: null }
  ])('Accepts root comment: %j', async body => {
    const { rpc } = userRpc({
      ...comment,
      parent_id: null
    });

    const res = await request(app)
      .post('/api/posts/1/comments')
      .set(auth)
      .send(body);

    expect(res.status).toBe(201);
    expect(res.body.data.parent_id).toBeNull();

    expect(rpc).toHaveBeenCalledWith(
      'create_post_comment',
      {
        p_post_id: 1,
        p_content: 'Reply',
        p_parent_id: null
      }
    );
  });

  it.each([
    0,
    -1,
    1.5,
    '14',
    true,
    Number.MAX_SAFE_INTEGER + 1
  ])('Rejects invalid parent ID: %j', async parent_id => {
    const { rpc } = userRpc({});

    const res = await request(app)
      .post('/api/posts/1/comments')
      .set(auth)
      .send({
        content: 'Reply',
        parent_id
      });

    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('Maps invalid parent RPC error to 400', async () => {
    userRpc(null, {
      message: 'ERR_INVALID_PARENT'
    });

    const res = await request(app)
      .post('/api/posts/1/comments')
      .set(auth)
      .send({
        content: 'Reply',
        parent_id: 14
      });

    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field)
      .toBe('parent_id');
  });
});

describe('BE19 reaction state', () => {
  it.each(['like', null])(
    'Uses verified JWT and returns %s',
    async my_reaction => {
      const post = {
        id: 1,
        like_count: 2,
        comment_count: 3,
        share_count: 4,
        my_reaction
      };

      const { rpc, client, getUser } = userRpc(post);

      const res = await request(app)
        .get('/api/posts/1')
        .set(auth);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ ...post, type: 'RECIPE', edited_at: null });

      expect(getUser)
        .toHaveBeenCalledWith('valid-token');

      expect(client)
        .toHaveBeenCalledWith('valid-token');

      expect(rpc).toHaveBeenCalledWith(
        'get_public_post',
        { p_id: 1 }
      );

      expect(res.headers['cache-control'])
        .toContain('no-store');

      expect(res.headers.vary)
        .toMatch(/Authorization/i);
    }
  );

  it('Guest still reads public post', async () => {
    const rpc = publicRpc({
      id: 1,
      like_count: 0,
      comment_count: 0,
      share_count: 0,
      my_reaction: null
    });

    const res = await request(app)
      .get('/api/posts/1');

    expect(res.status).toBe(200);
    expect(res.body.data.my_reaction).toBeNull();

    expect(rpc).toHaveBeenCalledWith(
      'get_public_post',
      { p_id: 1 }
    );
  });

  it('Expired token returns 401', async () => {
    const rpc = publicRpc({});

    vi.spyOn(supabase, 'getAnonClient')
      .mockReturnValue({
        rpc,
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'expired' }
          })
        }
      });

    const res = await request(app)
      .get('/api/posts/1')
      .set('Authorization', 'Bearer expired');

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('Malformed token returns 401', async () => {
    const rpc = publicRpc({});

    const res = await request(app)
      .get('/api/posts/1')
      .set('Authorization', 'bad');

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});