import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, validateMediaFile } from './mediaValidation'

const makeFile = (name, type, size = 1024) => ({ name, type, size })

describe('validateMediaFile (FS03)', () => {
  it('accepts .jpg, .jpeg, .png, .webp images within 5 MB', () => {
    expect(validateMediaFile(makeFile('a.jpg', 'image/jpeg', 100))).toEqual({ ok: true, type: 'IMAGE', mime: 'image/jpeg' })
    expect(validateMediaFile(makeFile('b.JPEG', 'image/jpeg', 100))).toEqual({ ok: true, type: 'IMAGE', mime: 'image/jpeg' })
    expect(validateMediaFile(makeFile('c.png', 'image/png', 100))).toEqual({ ok: true, type: 'IMAGE', mime: 'image/png' })
    expect(validateMediaFile(makeFile('d.webp', 'image/webp', 100))).toEqual({ ok: true, type: 'IMAGE', mime: 'image/webp' })
  })

  it('accepts .mp4 only when allowVideo is true and within 25 MB', () => {
    expect(validateMediaFile(makeFile('clip.mp4', 'video/mp4', 1024), { allowVideo: false }).ok).toBe(false)
    expect(validateMediaFile(makeFile('clip.mp4', 'video/mp4', 1024), { allowVideo: true })).toEqual({
      ok: true,
      type: 'VIDEO',
      mime: 'video/mp4',
    })
  })

  it('rejects unsupported extensions, mismatched MIME types, and empty files', () => {
    expect(validateMediaFile(makeFile('anim.gif', 'image/gif', 100))).toMatchObject({ ok: false, error: expect.stringMatching(/\.jpg/) })
    expect(validateMediaFile(makeFile('doc.pdf', 'application/pdf', 100), { allowVideo: true })).toMatchObject({ ok: false })
    expect(validateMediaFile(makeFile('fake.jpg', 'image/png', 100))).toMatchObject({ ok: false })
    expect(validateMediaFile(makeFile('empty.png', 'image/png', 0))).toMatchObject({ ok: false, error: expect.stringMatching(/trống/) })
  })

  it('rejects oversized images (> 5 MB) and oversized videos (> 25 MB)', () => {
    expect(validateMediaFile(makeFile('big.jpg', 'image/jpeg', MAX_IMAGE_BYTES + 1))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/5 MB/),
    })
    expect(validateMediaFile(makeFile('big.mp4', 'video/mp4', MAX_VIDEO_BYTES + 1), { allowVideo: true })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/25 MB/),
    })
  })
})
