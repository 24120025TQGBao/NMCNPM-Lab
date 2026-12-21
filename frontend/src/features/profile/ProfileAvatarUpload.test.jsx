import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MAX_IMAGE_BYTES } from '../../lib/mediaValidation'
import { renderRoutes } from '../../test/renderWithAuth'
import { ProfileForm } from './ProfileForm'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  me: { getProfile: vi.fn(), updateProfile: vi.fn() },
  uploads: { uploadAvatar: vi.fn() },
}))
const { me, uploads } = await import('../../lib/api')

const refreshProfile = vi.fn()

function renderForm() {
  return renderRoutes(
    [
      { path: '/login', element: <p>login</p> },
      { path: '/me/profile', element: <ProfileForm /> },
    ],
    { authValue: { status: 'member', isAuthenticated: true, refreshProfile }, initialEntry: '/me/profile' },
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  me.getProfile.mockResolvedValue({ displayName: 'Minh', avatarUrl: null })
  refreshProfile.mockResolvedValue(undefined)
})

describe('ProfileForm avatar upload (FS03 / US22)', () => {
  it('blocks invalid format and oversized files with an error message without uploading', async () => {
    renderForm()
    await waitFor(() => expect(screen.getByLabelText('Tên hiển thị')).toHaveValue('Minh'))

    const input = screen.getByLabelText('Tải ảnh đại diện từ máy')
    const videoFile = new File(['mp4'], 'clip.mp4', { type: 'video/mp4' })
    fireEvent.change(input, { target: { files: [videoFile] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/\.jpg, \.png hoặc \.webp/)
    expect(uploads.uploadAvatar).not.toHaveBeenCalled()

    const bigFile = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(bigFile, 'size', { value: MAX_IMAGE_BYTES + 1 })
    fireEvent.change(input, { target: { files: [bigFile] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/5 MB/)
    expect(uploads.uploadAvatar).not.toHaveBeenCalled()
  })

  it('uploads a valid avatar, fills avatarUrl, shows preview, and saves profile', async () => {
    const user = userEvent.setup()
    const uploadedUrl = 'https://example.supabase.co/storage/v1/object/public/avatars/u1/a.png'
    uploads.uploadAvatar.mockResolvedValue({ path: 'u1/a.png', url: uploadedUrl, type: 'IMAGE' })
    me.updateProfile.mockResolvedValue({ displayName: 'Minh', avatarUrl: uploadedUrl })

    renderForm()
    await waitFor(() => expect(screen.getByLabelText('Tên hiển thị')).toHaveValue('Minh'))

    const input = screen.getByLabelText('Tải ảnh đại diện từ máy')
    const validFile = new File(['png'], 'avatar.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [validFile] } })

    await waitFor(() => expect(uploads.uploadAvatar).toHaveBeenCalledWith(validFile))
    expect(screen.getByLabelText('Địa chỉ ảnh đại diện')).toHaveValue(uploadedUrl)
    expect(screen.getByAltText('Minh')).toHaveAttribute('src', uploadedUrl)

    await user.click(screen.getByRole('button', { name: 'Lưu thông tin' }))
    await waitFor(() => expect(me.updateProfile).toHaveBeenCalledWith({ displayName: 'Minh', avatarUrl: uploadedUrl }))
    expect(refreshProfile).toHaveBeenCalled()
  })
})
