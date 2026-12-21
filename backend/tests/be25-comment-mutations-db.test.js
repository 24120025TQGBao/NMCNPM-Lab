
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach
} from 'vitest';

import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import request from 'supertest';

import { createApp } from '../src/app.js';
import { getAnonClient } from '../src/lib/supabase.js';

describe.skipIf(process.env.BE25_RUN_REAL_DB !== '1')(
  'BE25 - Comment mutations (real database)',
  () => {
    let app;

    let userA;
    let userB;

    let postId;
    let reviewId;
    let comment;

    let createdComments = [];

    // Kiểm tra biến môi trường.
    function required(name) {
      const value = process.env[name];

      if (!value) {
        throw new Error(
          `Missing environment variable: ${name}`
        );
      }

      return value;
    }

    // Đăng nhập Supabase thật.
    async function login(email, password) {
      const client = createClient(
        required('SUPABASE_URL'),
        required('SUPABASE_ANON_KEY'),
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          }
        }
      );

      const { data, error } =
        await client.auth.signInWithPassword({
          email,
          password
        });

      if (error || !data.session) {
        throw new Error(
          `Login failed: ${error?.message}`
        );
      }

      return {
        id: data.user.id,
        token: data.session.access_token
      };
    }

    function auth(user) {
      return {
        Authorization: `Bearer ${user.token}`
      };
    }

    function endpoint(pid, cid) {
      return `/api/posts/${pid}/comments/${cid}`;
    }

    // Tạo comment mới để kiểm thử.
    async function createComment(
      user = userA,
      pid = postId,
      parentId = null
    ) {
      const res = await request(app)
        .post(`/api/posts/${pid}/comments`)
        .set(auth(user))
        .send({
          content: `BE25 test ${randomUUID()}`,
          parent_id: parentId
        });

      expect(res.status).toBe(201);

      const data = res.body.data;

      createdComments.push({
        id: data.id,
        postId: pid,
        user,
        deleted: false
      });

      return data;
    }

    // Gọi endpoint sửa comment.
    async function update(
      user = userA,
      pid = postId,
      cid = comment.id,
      content = 'Edited comment'
    ) {
      const req = request(app)
        .put(endpoint(pid, cid))
        .send({ content });

      if (user) {
        req.set(auth(user));
      }

      return req;
    }

    // Gọi endpoint xóa comment.
    async function remove(
      user = userA,
      pid = postId,
      cid = comment.id
    ) {
      const req = request(app)
        .delete(endpoint(pid, cid));

      if (user) {
        req.set(auth(user));
      }

      const res = await req;

      if (res.status === 200) {
        const fixture = createdComments.find(
          item =>
            item.id === cid &&
            item.postId === pid
        );

        if (fixture) {
          fixture.deleted = true;
        }
      }

      return res;
    }

    // Tìm comment trong danh sách công khai.
    async function findPublicComment(pid, cid) {
      let page = 1;
      const limit = 50;

      while (true) {
        const res = await request(app)
          .get(`/api/posts/${pid}/comments`)
          .query({ page, limit });

        expect(res.status).toBe(200);

        const found = res.body.data.find(
          item => item.id === cid
        );

        if (found) {
          return found;
        }

        if (
          page * limit >= res.body.meta.total ||
          res.body.data.length === 0
        ) {
          return undefined;
        }

        page++;
      }
    }

    beforeAll(async () => {
      app = createApp();

      // Hai tài khoản thật.
      userA = await login(
        required('BE25_TEST_EMAIL_A'),
        required('BE25_TEST_PASSWORD_A')
      );

      userB = await login(
        required('BE25_TEST_EMAIL_B'),
        required('BE25_TEST_PASSWORD_B')
      );

      expect(userA.id).not.toBe(userB.id);

      const db = getAnonClient();

      // Tìm bài RECIPE của tài khoản test A.
      const {
        data: recipe,
        error: recipeError
      } = await db
        .from('bai_dang')
        .select('ma_bai')
        .eq('loai_bai', 'RECIPE')
        .eq('trang_thai', 'PUBLIC')
        .eq('ma_tac_gia', userA.id)
        .not('ma_ct', 'is', null)
        .order('ma_bai', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (recipeError) throw recipeError;

      // Tìm bài REVIEW của tài khoản test A.
      const {
        data: review,
        error: reviewError
      } = await db
        .from('bai_dang')
        .select(`
          ma_bai,
          quan_an!inner(trang_thai)
        `)
        .eq('loai_bai', 'REVIEW')
        .eq('trang_thai', 'PUBLIC')
        .eq('ma_tac_gia', userA.id)
        .eq('quan_an.trang_thai', 'ACTIVE')
        .order('ma_bai', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (reviewError) throw reviewError;

      if (!recipe) {
        throw new Error(
          'Tài khoản test A chưa có bài RECIPE công khai'
        );
      }

      if (!review) {
        throw new Error(
          'Tài khoản test A chưa có bài REVIEW công khai'
        );
      }

      postId = recipe.ma_bai;
      reviewId = review.ma_bai;

    }, 30000);

    // Mỗi test có một comment riêng.
    beforeEach(async () => {
      createdComments = [];

      comment = await createComment();

    }, 30000);

    // Dọn dẹp comment do test tạo.
    afterEach(async () => {
      const errors = [];

      // Xóa reply trước, comment cha sau.
      for (const item of [...createdComments].reverse()) {
        if (item.deleted) {
          continue;
        }

        try {
          const res = await remove(
            item.user,
            item.postId,
            item.id
          );

          if (![200, 404].includes(res.status)) {
            errors.push(
              `Cleanup failed for comment ${item.id}`
            );
          }
        } catch (error) {
          errors.push(error.message);
        }
      }

      expect(errors).toEqual([]);

    }, 60000);

    describe('Update comment', () => {
      it('allows the author to edit their comment', async () => {
        const res = await update();

        expect(res.status).toBe(200);

        expect(res.body.data).toMatchObject({
          id: comment.id,
          post_id: postId,
          content: 'Edited comment',
          author: {
            id: userA.id
          }
        });

        expect(res.body.data.edited_at)
          .toBeTruthy();
      }, 15000);

      it('preserves created_at and author', async () => {
        const res = await update();

        expect(res.status).toBe(200);

        expect(res.body.data.created_at)
          .toBe(comment.created_at);

        expect(res.body.data.author)
          .toEqual(comment.author);

        expect(res.body.data.parent_id)
          .toBe(comment.parent_id);
      }, 15000);

      it('preserves parent_id when editing a reply', async () => {
        const reply = await createComment(
          userB,
          postId,
          comment.id
        );

        const res = await update(
          userB,
          postId,
          reply.id,
          'Edited reply'
        );

        expect(res.status).toBe(200);

        expect(res.body.data).toMatchObject({
          id: reply.id,
          post_id: postId,
          parent_id: comment.id,
          content: 'Edited reply'
        });
      }, 30000);

      it('trims the updated content', async () => {
        const res = await update(
          userA,
          postId,
          comment.id,
          '   Edited comment   '
        );

        expect(res.status).toBe(200);

        expect(res.body.data.content)
          .toBe('Edited comment');
      }, 15000);

      it('sanitizes HTML content', async () => {
        const res = await update(
          userA,
          postId,
          comment.id,
          '<b>Edited comment</b>'
        );

        expect(res.status).toBe(200);

        expect(res.body.data.content)
          .toBe('Edited comment');
      }, 15000);

      it.each([
        '',
        '   ',
        '\t\n',
        null,
        123,
        '<b></b>',
        'a'.repeat(2001)
      ])('rejects invalid content', async content => {
        const res = await update(
          userA,
          postId,
          comment.id,
          content
        );

        expect(res.status).toBe(400);

        expect(res.body.error.code)
          .toBe('VALIDATION_ERROR');

        const stored = await findPublicComment(
          postId,
          comment.id
        );

        expect(stored).toBeDefined();

        expect(stored.content)
          .toBe(comment.content);
      }, 60000);

      it('does not expose author email', async () => {
        const res = await update();

        expect(res.status).toBe(200);

        expect(res.body.data.author)
          .not.toHaveProperty('email');
      }, 15000);

      it('returns updated content in public results', async () => {
        const res = await update();

        expect(res.status).toBe(200);

        const stored = await findPublicComment(
          postId,
          comment.id
        );

        expect(stored).toBeDefined();

        expect(stored.content)
          .toBe('Edited comment');

        expect(stored.edited_at)
          .toBeTruthy();
      }, 60000);

      it('allows editing a comment on a REVIEW post', async () => {
        const reviewComment = await createComment(
          userA,
          reviewId
        );

        const res = await update(
          userA,
          reviewId,
          reviewComment.id,
          'Edited review comment'
        );

        expect(res.status).toBe(200);

        expect(res.body.data.content)
          .toBe('Edited review comment');
      }, 30000);
    });

    describe('Delete comment', () => {
      it('allows the author to soft-delete their comment', async () => {
        const res = await remove();

        expect(res.status).toBe(200);

        expect(res.body.data).toEqual({
          id: comment.id,
          post_id: postId,
          status: 'DELETED'
        });
      }, 15000);

      it('excludes deleted comments from public results', async () => {
        const res = await remove();

        expect(res.status).toBe(200);

        const stored = await findPublicComment(
          postId,
          comment.id
        );

        expect(stored).toBeUndefined();
      }, 60000);

      it('preserves replies when deleting their parent', async () => {
        const reply = await createComment(
          userB,
          postId,
          comment.id
        );

        const res = await remove();

        expect(res.status).toBe(200);

        const stored = await findPublicComment(
          postId,
          reply.id
        );

        expect(stored).toMatchObject({
          id: reply.id,
          parent_id: comment.id,
          content: reply.content
        });
      }, 60000);

      it('rejects editing a deleted comment', async () => {
        const deleted = await remove();

        expect(deleted.status).toBe(200);

        const edited = await update();

        expect(edited.status).toBe(404);
      }, 30000);

      it('rejects deleting the same comment twice', async () => {
        const first = await remove();
        const second = await remove();

        expect(first.status).toBe(200);
        expect(second.status).toBe(404);
      }, 30000);

      it('allows deleting a comment on a REVIEW post', async () => {
        const reviewComment = await createComment(
          userA,
          reviewId
        );

        const res = await remove(
          userA,
          reviewId,
          reviewComment.id
        );

        expect(res.status).toBe(200);

        expect(res.body.data.status)
          .toBe('DELETED');
      }, 30000);
    });

    describe.each([
      ['update', update],
      ['delete', remove]
    ])('%s authorization', (_name, mutate) => {

      it('rejects another user', async () => {
        const res = await mutate(userB);

        expect(res.status).toBe(403);

        expect(res.body.error.code)
          .toBe('FORBIDDEN');

        const stored = await findPublicComment(
          postId,
          comment.id
        );

        expect(stored).toBeDefined();

        expect(stored.content)
          .toBe(comment.content);
      }, 60000);

      it('rejects anonymous callers', async () => {
        const res = await mutate(null);

        expect(res.status).toBe(401);

        expect(res.body.error.code)
          .toBe('UNAUTHORIZED');
      }, 15000);

      it('rejects a comment belonging to another post', async () => {
        const res = await mutate(
          userA,
          reviewId,
          comment.id
        );

        expect(res.status).toBe(404);

        expect(res.body.error.code)
          .toBe('NOT_FOUND');
      }, 15000);
    });
  }
);
