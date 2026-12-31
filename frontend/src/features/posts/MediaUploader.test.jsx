import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MAX_IMAGE_BYTES } from '../../lib/mediaValidation'
import { MediaUploader } from './MediaUploader'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  uploads: { uploadPostMedia: vi.fn(), uploadAvatar: vi.fn() },
}))
const { uploads } = await import('../../lib/api')

function Harness({ initial = [], maxItems = 10 }) {
  const [items, setItems] = useState(initial)
  return <MediaUploader items={items} onChange={setItems} maxItems={maxItems} />
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('MediaUploader (FS03)', () => {
  it('blocks unsupported file format with an error alert without calling the API', async () => {
    render(<Harness />)
    const input = screen.getByLabelText('Tải ảnh hoặc video bài viết')
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })

    fireEvent.change(input, { target: { files: [badFile] } })

    expect(await screen.findByRole('alert')).toHaveTextContent(/\.jpg, \.png, \.webp hoặc \.mp4/)
    expect(uploads.uploadPostMedia).not.toHaveBeenCalled()
  })

  it('blocks oversized images (> 5 MB) with a clear error message', async () => {
    render(<Harness />)
    const input = screen.getByLabelText('Tải ảnh hoặc video bài viết')
    const bigFile = new File(['x'], 'huge.jpg', { type: 'image/jpeg' })
    Object.defineProperty(bigFile, 'size', { value: MAX_IMAGE_BYTES + 10 })

    fireEvent.change(input, { target: { files: [bigFile] } })

    expect(await screen.findByRole('alert')).toHaveTextContent(/5 MB/)
    expect(uploads.uploadPostMedia).not.toHaveBeenCalled()
  })

  it('uploads valid image and mp4 files, shows previews, and allows removing items', async () => {
    const user = userEvent.setup()
    uploads.uploadPostMedia
      .mockResolvedValueOnce({ path: 'u1/photo.webp', url: 'https://signed.test/photo.webp', type: 'IMAGE' })
      .mockResolvedValueOnce({ path: 'u1/clip.mp4', url: 'https://signed.test/clip.mp4', type: 'VIDEO' })

    render(<Harness />)
    const input = screen.getByLabelText('Tải ảnh hoặc video bài viết')
    const imgFile = new File(['img'], 'photo.webp', { type: 'image/webp' })
    const videoFile = new File(['vid'], 'clip.mp4', { type: 'video/mp4' })

    fireEvent.change(input, { target: { files: [imgFile, videoFile] } })

    await waitFor(() => expect(uploads.uploadPostMedia).toHaveBeenCalledTimes(2))
    expect(await screen.findByAltText('photo.webp')).toHaveAttribute('src', 'https://signed.test/photo.webp')
    expect(screen.getByText('clip.mp4')).toBeInTheDocument()
    expect(screen.getByText('2/10')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Xóa tệp photo.webp' }))
    expect(screen.queryByAltText('photo.webp')).not.toBeInTheDocument()
    expect(screen.getByText('1/10')).toBeInTheDocument()
  })
})
