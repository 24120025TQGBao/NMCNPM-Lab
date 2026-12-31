import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as supabaseLib from '../src/lib/supabase.js';
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  validateUploadedFile
} from '../src/utils/mediaValidation.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const AUTH = { Authorization: 'Bearer valid-token' };

const JPEG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG_BUF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const WEBP_BUF = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
const MP4_BUF = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
const FAKE_TEXT_BUF = Buffer.from('not a real image payload at all');

function mockAuth(userId = USER_ID) {
  vi.spyOn(supabaseLib, 'getAnonClient').mockReturnValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: userId } },
        error: null
      })
    },
    rpc: vi.fn(),
    storage: {
      from: vi.fn()
    }
  });
}

describe('FS03 mediaValidation utility', () => {
  it('accepts valid jpg, png, webp images and mp4 video when allowed', () => {
    expect(validateUploadedFile({ filename: 'a.jpg', mimeType: 'image/jpeg', buffer: JPEG_BUF })).toMatchObject({
      ext: '.jpg',
      mime: 'image/jpeg',
      type: 'IMAGE'
    });
    expect(validateUploadedFile({ filename: 'a.PNG', mimeType: 'image/png', buffer: PNG_BUF })).toMatchObject({
      ext: '.png',
      mime: 'image/png',
      type: 'IMAGE'
    });
    expect(validateUploadedFile({ filename: 'a.webp', mimeType: 'image/webp', buffer: WEBP_BUF })).toMatchObject({
      ext: '.webp',
      mime: 'image/webp',
      type: 'IMAGE'
    });
    expect(
      validateUploadedFile({ filename: 'clip.mp4', mimeType: 'video/mp4', buffer: MP4_BUF }, { allowVideo: true })
    ).toMatchObject({
      ext: '.mp4',
      mime: 'video/mp4',
      type: 'VIDEO'
    });
  });

  it('rejects unsupported extensions, spoofed magic bytes, and mp4 when allowVideo is false', () => {
    expect(() =>
      validateUploadedFile({ filename: 'anim.gif', mimeType: 'image/gif', buffer: JPEG_BUF })
    ).toThrow(/\.jpg, \.png hoặc \.webp/);

    expect(() =>
      validateUploadedFile({ filename: 'spoof.jpg', mimeType: 'image/jpeg', buffer: FAKE_TEXT_BUF })
    ).toThrow(/Nội dung tệp không hợp lệ/);

    expect(() =>
      validateUploadedFile({ filename: 'clip.mp4', mimeType: 'video/mp4', buffer: MP4_BUF }, { allowVideo: false })
    ).toThrow(/\.jpg, \.png hoặc \.webp/);
  });

  it('rejects oversized images (> 5 MB) and videos (> 25 MB)', () => {
    const bigJpg = Buffer.concat([JPEG_BUF, Buffer.alloc(MAX_IMAGE_BYTES)]);
    expect(() =>
      validateUploadedFile({ filename: 'big.jpg', mimeType: 'image/jpeg', buffer: bigJpg }, { allowVideo: true })
    ).toThrow(/5 MB/);

    const bigMp4 = Buffer.concat([MP4_BUF, Buffer.alloc(MAX_VIDEO_BYTES)]);
    expect(() =>
      validateUploadedFile({ filename: 'big.mp4', mimeType: 'video/mp4', buffer: bigMp4 }, { allowVideo: true })
    ).toThrow(/25 MB/);
  });
});

describe('FS03 upload & post attachment APIs', () => {
  let app;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app = createApp();
  });

  it('POST /api/uploads/avatar rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .post('/api/uploads/avatar')
      .attach('file', JPEG_BUF, { filename: 'avatar.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('POST /api/uploads/avatar uploads to avatars bucket with upsert:false and returns public URL', async () => {
    mockAuth();
    const upload = vi.fn().mockResolvedValue({ data: { path: `${USER_ID}/mock.png` }, error: null });
    const getPublicUrl = vi.fn(p => ({ data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/avatars/${p}` } }));
    const from = vi.fn().mockReturnValue({ upload, getPublicUrl });
    vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({ storage: { from } });

    const res = await request(app)
      .post('/api/uploads/avatar')
      .set(AUTH)
      .attach('file', PNG_BUF, { filename: 'avatar.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(from).toHaveBeenCalledWith('avatars');
    expect(upload).toHaveBeenCalledTimes(1);
    const [uploadedPath, uploadedBuf, opts] = upload.mock.calls[0];
    expect(uploadedPath).toMatch(new RegExp(`^${USER_ID}/[0-9a-f-]+\\.png$`));
    expect(Buffer.isBuffer(uploadedBuf)).toBe(true);
    expect(opts).toEqual({ contentType: 'image/png', upsert: false });
    expect(res.body.data).toMatchObject({
      bucket: 'avatars',
      path: uploadedPath,
      url: `https://example.supabase.co/storage/v1/object/public/avatars/${uploadedPath}`,
      type: 'IMAGE',
      mime_type: 'image/png'
    });
  });

  it('POST /api/uploads/avatar blocks spoofed or unsupported files before touching Storage', async () => {
    mockAuth();
    const spyClient = vi.spyOn(supabaseLib, 'createUserClient');

    const res = await request(app)
      .post('/api/uploads/avatar')
      .set(AUTH)
      .attach('file', FAKE_TEXT_BUF, { filename: 'evil.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(spyClient).not.toHaveBeenCalled();

    const mp4Res = await request(app)
      .post('/api/uploads/avatar')
      .set(AUTH)
      .attach('file', MP4_BUF, { filename: 'video.mp4', contentType: 'video/mp4' });

    expect(mp4Res.status).toBe(400);
    expect(mp4Res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(spyClient).not.toHaveBeenCalled();
  });

  it('POST /api/uploads/avatar blocks files exceeding 5 MB with 413 FILE_TOO_LARGE', async () => {
    mockAuth();
    const spyClient = vi.spyOn(supabaseLib, 'createUserClient');
    const oversized = Buffer.concat([JPEG_BUF, Buffer.alloc(MAX_IMAGE_BYTES + 100 * 1024)]);

    const res = await request(app)
      .post('/api/uploads/avatar')
      .set(AUTH)
      .attach('file', oversized, { filename: 'huge.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(res.body.error.message).toMatch(/5 MB/);
    expect(spyClient).not.toHaveBeenCalled();
  });

  it('POST /api/uploads/media supports mp4 video and returns signed preview URL', async () => {
    mockAuth();
    const upload = vi.fn().mockResolvedValue({ data: {}, error: null });
    const createSignedUrl = vi.fn(p => Promise.resolve({
      data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/post-media/${p}?token=abc` },
      error: null
    }));
    const from = vi.fn().mockReturnValue({ upload, createSignedUrl });
    vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({ storage: { from } });

    const res = await request(app)
      .post('/api/uploads/media')
      .set(AUTH)
      .attach('file', MP4_BUF, { filename: 'cooking.mp4', contentType: 'video/mp4' });

    expect(res.status).toBe(201);
    expect(from).toHaveBeenCalledWith('post-media');
    const [uploadedPath, , opts] = upload.mock.calls[0];
    expect(uploadedPath).toMatch(new RegExp(`^${USER_ID}/[0-9a-f-]+\\.mp4$`));
    expect(opts).toEqual({ contentType: 'video/mp4', upsert: false });
    expect(res.body.data).toMatchObject({
      bucket: 'post-media',
      path: uploadedPath,
      type: 'VIDEO',
      mime_type: 'video/mp4',
      url: `https://example.supabase.co/storage/v1/object/sign/post-media/${uploadedPath}?token=abc`
    });
  });

  it('POST /api/uploads/media maps Storage RLS forbidden errors to 403', async () => {
    mockAuth();
    const upload = vi.fn().mockResolvedValue({
      data: null,
      error: { statusCode: '403', message: 'new row violates row-level security policy' }
    });
    vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({
      storage: { from: vi.fn().mockReturnValue({ upload }) }
    });

    const res = await request(app)
      .post('/api/uploads/media')
      .set(AUTH)
      .attach('file', WEBP_BUF, { filename: 'dish.webp', contentType: 'image/webp' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('POST /api/posts persists attachments via create_post_with_recipe and returns signed URLs', async () => {
    mockAuth();
    const mediaPath = `${USER_ID}/dish-photo.jpg`;
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id: 88,
        title: 'Phở bò kèm ảnh',
        content: 'Rất ngon',
        created_at: '2026-12-21T00:00:00.000Z',
        dish: { id: 17, name: 'Phở bò' },
        author: { id: USER_ID, display_name: 'Minh' },
        ingredients: [{ ingredient_id: 100, name: 'Gầu bò', quantity: 500, unit: 'g', role: 'PRIMARY' }],
        steps: [{ order: 1, content: 'Ninh xương' }],
        attachments: [{ id: 1, path: mediaPath, type: 'IMAGE', order: 0 }]
      },
      error: null
    });
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [{ path: mediaPath, signedUrl: 'https://signed.test/dish-photo.jpg?sig=1' }],
      error: null
    });
    vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({
      rpc,
      storage: { from: vi.fn().mockReturnValue({ createSignedUrls }) }
    });

    const res = await request(app)
      .post('/api/posts')
      .set(AUTH)
      .send({
        dish_id: 17,
        title: 'Phở bò kèm ảnh',
        content: 'Rất ngon',
        ingredients: [{ ingredient_id: 100, quantity: 500, unit: 'g', role: 'PRIMARY' }],
        steps: [{ content: 'Ninh xương' }],
        attachments: [{ path: mediaPath, type: 'IMAGE' }]
      });

    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith(
      'create_post_with_recipe',
      expect.objectContaining({
        p_attachments: [{ path: mediaPath, type: 'IMAGE' }]
      })
    );
    expect(res.body.data.attachments).toEqual([
      { id: 1, path: mediaPath, type: 'IMAGE', order: 0, url: 'https://signed.test/dish-photo.jpg?sig=1' }
    ]);
  });

  it('POST /api/posts/:id/attachments attaches media to an owned post (supports US14 & US15)', async () => {
    mockAuth();
    const mediaPath = `${USER_ID}/review.webp`;
    const rpc = vi.fn().mockResolvedValue({
      data: [{ id: 9, path: mediaPath, type: 'IMAGE', order: 0 }],
      error: null
    });
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [{ path: mediaPath, signedUrl: 'https://signed.test/review.webp?sig=2' }],
      error: null
    });
    vi.spyOn(supabaseLib, 'createUserClient').mockReturnValue({
      rpc,
      storage: { from: vi.fn().mockReturnValue({ createSignedUrls }) }
    });

    const res = await request(app)
      .post('/api/posts/50/attachments')
      .set(AUTH)
      .send({ attachments: [{ path: mediaPath, type: 'IMAGE' }] });

    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('attach_post_media', {
      p_post_id: 50,
      p_attachments: [{ path: mediaPath, type: 'IMAGE' }]
    });
    expect(res.body.data).toEqual([
      { id: 9, path: mediaPath, type: 'IMAGE', order: 0, url: 'https://signed.test/review.webp?sig=2' }
    ]);
  });

  it('GET /api/posts/:id signs attachment URLs for public posts', async () => {
    const mediaPath = `${USER_ID}/photo.png`;
    const rpc = vi.fn().mockResolvedValue({
      data: {
        id: 88,
        title: 'Phở bò',
        content: 'Ngon',
        attachments: [{ id: 3, path: mediaPath, type: 'IMAGE', order: 0 }]
      },
      error: null
    });
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [{ path: mediaPath, signedUrl: 'https://signed.test/photo.png?sig=3' }],
      error: null
    });
    vi.spyOn(supabaseLib, 'getAnonClient').mockReturnValue({
      rpc,
      storage: { from: vi.fn().mockReturnValue({ createSignedUrls }) }
    });

    const res = await request(app).get('/api/posts/88');
    expect(res.status).toBe(200);
    expect(res.body.data.attachments[0].url).toBe('https://signed.test/photo.png?sig=3');
  });
});
