import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { parseApiError } from '../../lib/api/errors'
import { renderRoutes } from '../../test/renderWithAuth'
import { RequireAuth } from '../auth/RequireAuth'
import ProfilePage from './ProfilePage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  me: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    getAllergies: vi.fn(),
    updateAllergies: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
  allergyGroups: { list: vi.fn() },
  dishAttributes: { list: vi.fn() },
  ingredients: { search: vi.fn() },
}))
const { me, allergyGroups, dishAttributes, ingredients } = await import('../../lib/api')

const GROUPS = [
  { id: 1, slug: 'hai-san', name: 'Hải sản' },
  { id: 2, slug: 'dau-phong', name: 'Đậu phộng' },
  { id: 3, slug: 'sua', name: 'Sữa' },
]
const ATTRIBUTES = [
  { id: 10, group: 'CATEGORY', name: 'Món nước' },
  { id: 11, group: 'CATEGORY', name: 'Món khô' },
  { id: 20, group: 'FLAVOR', name: 'Cay' },
  { id: 21, group: 'FLAVOR', name: 'Thanh' },
]
const INGREDIENTS = [{ id: 7, name: 'Tôm', isBasicPantry: false }, { id: 8, name: 'Cà chua', isBasicPantry: false }]
const norm = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const PROFILE = { displayName: 'Minh', avatarUrl: null, dietaryNotes: 'Ít cay' }
const EMPTY_ALLERGIES = { allergyGroupIds: [], ingredientRestrictions: [] }
const EMPTY_PREFERENCES = { attributeIds: [], attributes: [] }
const apiError = (status, body = null) => parseApiError(status, body)
const refreshProfile = vi.fn()

function renderPage(authValue = { status: 'member', isAuthenticated: true, refreshProfile }) {
  return renderRoutes(
    [
      { path: '/login', element: <p>trang đăng nhập</p> },
      { element: <RequireAuth />, children: [{ path: '/me/profile', element: <ProfilePage /> }] },
    ],
    { authValue, initialEntry: '/me/profile' },
  )
}

const infoSection = () => screen.getByRole('region', { name: 'Thông tin cá nhân' })
const preferencesSection = () => screen.getByRole('region', { name: 'Sở thích ăn uống' })
const allergySection = () => screen.getByRole('region', { name: 'Dị ứng và kiêng kỵ' })
const nameField = () => within(infoSection()).getByLabelText('Tên hiển thị')

beforeEach(() => {
  vi.clearAllMocks()
  me.getProfile.mockResolvedValue(PROFILE)
  me.getAllergies.mockResolvedValue(EMPTY_ALLERGIES)
  me.getPreferences.mockResolvedValue(EMPTY_PREFERENCES)
  allergyGroups.list.mockResolvedValue(GROUPS)
  dishAttributes.list.mockResolvedValue(ATTRIBUTES)
  refreshProfile.mockResolvedValue(undefined)
  ingredients.search.mockImplementation(async (q) => INGREDIENTS.filter((i) => norm(i.name).startsWith(norm(q))))
})

describe('ProfilePage loading', () => {
  it('renders canonical names from a freshly loaded saved restriction list', async () => {
    me.getAllergies.mockResolvedValue({ allergyGroupIds: [], ingredientRestrictions: [{ ingredientId: 7, type: 'ALLERGY', name: 'Tôm sú' }] })
    renderPage()
    const list = await screen.findByRole('list', { name: 'Nguyên liệu hạn chế' })
    expect(within(list).getByText('Tôm sú')).toBeInTheDocument()
    expect(within(list).queryByText('Nguyên liệu #7')).not.toBeInTheDocument()
    expect(ingredients.search).not.toHaveBeenCalled()
  })

  it('shows the saved profile and allergy list', async () => {
    me.getProfile.mockResolvedValue({ displayName: 'Minh', avatarUrl: 'https://x.test/a.png', dietaryNotes: 'Ít cay' })
    me.getAllergies.mockResolvedValue({ allergyGroupIds: [2], ingredientRestrictions: [{ ingredientId: 100, type: 'ALLERGY' }, { ingredientId: 210, type: 'AVOID' }] })
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Minh'))
    expect(within(infoSection()).getByLabelText('Địa chỉ ảnh đại diện')).toHaveValue('https://x.test/a.png')
    expect(within(infoSection()).getByLabelText('Ghi chú ăn uống')).toHaveValue('Ít cay')
    expect(await screen.findByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Hải sản' })).toHaveAttribute('aria-pressed', 'false')
    const list = screen.getByRole('list', { name: 'Nguyên liệu hạn chế' })
    // Response cũ thiếu tên mới cần nhãn ID dự phòng.
    expect(within(list).getByText('Nguyên liệu #100')).toBeInTheDocument()
    expect(within(list).getByLabelText('Loại hạn chế của Nguyên liệu #100')).toHaveValue('ALLERGY')
    expect(within(list).getByLabelText('Loại hạn chế của Nguyên liệu #210')).toHaveValue('AVOID')
  })

  it('shows a spinner first, then the empty states', async () => {
    renderPage()
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)
    expect(await screen.findByText('Chưa có nguyên liệu nào trong danh sách.')).toBeInTheDocument()
  })

  it('shows a retryable error when the profile fails to load', async () => {
    me.getProfile.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(PROFILE)
    renderPage()
    expect(await screen.findByText(/Máy chủ đang gặp sự cố/)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Thử lại' })[0])
    await waitFor(() => expect(nameField()).toHaveValue('Minh'))
  })

  it('shows the PROFILE_NOT_FOUND message on 409', async () => {
    me.getProfile.mockRejectedValue(apiError(409, { error: { code: 'PROFILE_NOT_FOUND', message: '' } }))
    me.getPreferences.mockRejectedValue(apiError(409, { error: { code: 'PROFILE_NOT_FOUND', message: '' } }))
    me.getAllergies.mockRejectedValue(apiError(409, { error: { code: 'PROFILE_NOT_FOUND', message: '' } }))
    renderPage()
    expect((await screen.findAllByText(/chưa có hồ sơ người dùng/)).length).toBe(3)
  })

  it('sends a guest to /login?redirectTo=/me/profile without calling the API', async () => {
    const router = renderPage({ status: 'guest' })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/me/profile')
    expect(me.getProfile).not.toHaveBeenCalled()
  })

  it('sends the member to login on a 401 from the API', async () => {
    me.getProfile.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    me.getPreferences.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    me.getAllergies.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    const router = renderPage()
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/me/profile')
  })
})

describe('ProfilePage profile form', () => {
  async function ready() {
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Minh'))
  }
  const save = (user) => user.click(within(infoSection()).getByRole('button', { name: 'Lưu thông tin' }))

  it('saves all three fields, shows "Đã lưu", matches the response and refreshes the header profile', async () => {
    const user = userEvent.setup()
    me.updateProfile.mockResolvedValue({ displayName: 'Minh Anh', avatarUrl: 'https://x.test/a.png', dietaryNotes: null })
    await ready()
    await user.clear(nameField())
    await user.type(nameField(), '  Minh Anh ')
    await user.type(within(infoSection()).getByLabelText('Địa chỉ ảnh đại diện'), 'https://x.test/a.png')
    await user.clear(within(infoSection()).getByLabelText('Ghi chú ăn uống'))
    await save(user)
    expect(await within(infoSection()).findByText('Đã lưu')).toBeInTheDocument()
    expect(me.updateProfile).toHaveBeenCalledWith({ displayName: '  Minh Anh ', avatarUrl: 'https://x.test/a.png', dietaryNotes: '' })
    expect(nameField()).toHaveValue('Minh Anh') // theo response
    expect(within(infoSection()).getByLabelText('Ghi chú ăn uống')).toHaveValue('')
    expect(refreshProfile).toHaveBeenCalledTimes(1)
  })

  it('still reports "Đã lưu" when refreshing the header fails', async () => {
    const user = userEvent.setup()
    me.updateProfile.mockResolvedValue(PROFILE)
    refreshProfile.mockRejectedValue(apiError(500))
    await ready()
    await save(user)
    expect(await within(infoSection()).findByText('Đã lưu')).toBeInTheDocument()
  })

  it('persists across a reload (save, leave, come back)', async () => {
    const user = userEvent.setup()
    let store = { ...PROFILE }
    me.getProfile.mockImplementation(async () => ({ ...store }))
    me.updateProfile.mockImplementation(async (input) => {
      store = { displayName: input.displayName.trim(), avatarUrl: input.avatarUrl.trim() || null, dietaryNotes: input.dietaryNotes.trim() || null }
      return { ...store }
    })
    await ready()
    await user.clear(nameField())
    await user.type(nameField(), 'Tên mới')
    await save(user)
    await within(infoSection()).findByText('Đã lưu')
    cleanup()
    renderPage()
    await waitFor(() => expect(nameField()).toHaveValue('Tên mới'))
  })

  it('validates on the client and does not call the API', async () => {
    const user = userEvent.setup()
    await ready()
    await user.clear(nameField())
    await user.type(within(infoSection()).getByLabelText('Địa chỉ ảnh đại diện'), 'ftp://x.test/a.png')
    await save(user)
    expect(await within(infoSection()).findByText('Nhập tên hiển thị.')).toBeInTheDocument()
    expect(within(infoSection()).getByText(/phải là URL dùng http/)).toBeInTheDocument()
    expect(nameField()).toHaveFocus()
    expect(me.updateProfile).not.toHaveBeenCalled()
  })

  it('rejects an over-long display name and over-long notes', async () => {
    const user = userEvent.setup()
    await ready()
    await user.clear(nameField())
    await user.click(nameField())
    await user.paste('a'.repeat(81))
    await user.click(within(infoSection()).getByLabelText('Ghi chú ăn uống'))
    await user.paste('x'.repeat(2001))
    await save(user)
    expect(await within(infoSection()).findByText('Tên hiển thị tối đa 80 ký tự.')).toBeInTheDocument()
    expect(within(infoSection()).getByText('Ghi chú ăn uống tối đa 2000 ký tự.')).toBeInTheDocument()
    expect(me.updateProfile).not.toHaveBeenCalled()
  })

  it('shows server 400 field errors under the field and keeps what was typed', async () => {
    const user = userEvent.setup()
    me.updateProfile.mockRejectedValue(apiError(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'avatar_url', message: 'Đường dẫn ảnh không hợp lệ' }] },
    }))
    await ready()
    await user.type(within(infoSection()).getByLabelText('Địa chỉ ảnh đại diện'), 'https://x.test/a.png')
    await save(user)
    expect(await within(infoSection()).findByText('Đường dẫn ảnh không hợp lệ')).toBeInTheDocument()
    expect(within(infoSection()).getByLabelText('Địa chỉ ảnh đại diện')).toHaveValue('https://x.test/a.png')
    expect(within(infoSection()).queryByText('Đã lưu')).not.toBeInTheDocument()
  })

  it('keeps the data and shows an error on 500, then saves on retry', async () => {
    const user = userEvent.setup()
    me.updateProfile.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce({ ...PROFILE, displayName: 'Minh B' })
    await ready()
    await user.type(nameField(), ' B')
    await save(user)
    expect(await within(infoSection()).findByRole('alert')).toHaveTextContent('Máy chủ đang gặp sự cố')
    expect(nameField()).toHaveValue('Minh B')
    await save(user)
    expect(await within(infoSection()).findByText('Đã lưu')).toBeInTheDocument()
  })

  it('shows the PROFILE_NOT_FOUND message when saving returns 409', async () => {
    const user = userEvent.setup()
    me.updateProfile.mockRejectedValue(apiError(409, { error: { code: 'PROFILE_NOT_FOUND', message: '' } }))
    await ready()
    await save(user)
    expect(await within(infoSection()).findByText(/chưa có hồ sơ người dùng/)).toBeInTheDocument()
    expect(nameField()).toHaveValue('Minh')
  })

  it('disables the form while saving so it cannot be sent twice', async () => {
    const user = userEvent.setup()
    let finish
    me.updateProfile.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    await ready()
    await save(user)
    const busy = await within(infoSection()).findByRole('button', { name: 'Đang lưu…' })
    expect(busy).toBeDisabled()
    await user.click(busy)
    expect(me.updateProfile).toHaveBeenCalledTimes(1)
    finish(PROFILE)
    await within(infoSection()).findByText('Đã lưu')
  })
})

describe('ProfilePage allergies', () => {
  it('searches ingredients through the real ingredients service with the typed text', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chưa có nguyên liệu nào trong danh sách.')
    await user.type(within(allergySection()).getByLabelText('Thêm nguyên liệu'), 'tô')
    await screen.findByRole('option', { name: 'Tôm' })
    expect(ingredients.search).toHaveBeenLastCalledWith('tô', expect.objectContaining({ limit: 8, signal: expect.any(AbortSignal) }))
  })

  it('shows "no match" and a retryable hint when the search fails', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chưa có nguyên liệu nào trong danh sách.')
    await user.type(within(allergySection()).getByLabelText('Thêm nguyên liệu'), 'zz')
    expect(await screen.findByText('Không tìm thấy nguyên liệu này.')).toBeInTheDocument()
    ingredients.search.mockRejectedValueOnce(apiError(500))
    await user.type(within(allergySection()).getByLabelText('Thêm nguyên liệu'), 'z')
    expect(await screen.findByText(/Không tải được gợi ý/)).toBeInTheDocument()
  })

  it('adds an ingredient with the keyboard (arrow keys then Enter)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chưa có nguyên liệu nào trong danh sách.')
    await user.type(within(allergySection()).getByLabelText('Thêm nguyên liệu'), 'c')
    await screen.findByRole('option', { name: 'Cà chua' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(await screen.findByLabelText('Loại hạn chế của Cà chua')).toHaveValue('ALLERGY')
  })

  async function ready() {
    renderPage()
    await screen.findByRole('button', { name: 'Hải sản' })
    await screen.findByText('Chưa có nguyên liệu nào trong danh sách.')
  }
  const save = (user) => user.click(within(allergySection()).getByRole('button', { name: 'Lưu dị ứng và kiêng kỵ' }))
  async function addIngredient(user, typed, optionName) {
    await user.type(within(allergySection()).getByLabelText('Thêm nguyên liệu'), typed)
    await user.click(await screen.findByRole('option', { name: new RegExp(optionName) }))
  }

  it('toggles groups, adds ingredients from autocomplete, changes the type, and saves both arrays', async () => {
    const user = userEvent.setup()
    me.updateAllergies.mockResolvedValue({ allergyGroupIds: [1, 3], ingredientRestrictions: [{ ingredientId: 7, type: 'AVOID' }, { ingredientId: 8, type: 'ALLERGY' }] })
    await ready()
    await user.click(screen.getByRole('button', { name: 'Hải sản' }))
    await user.click(screen.getByRole('button', { name: 'Sữa' }))
    await user.click(screen.getByRole('button', { name: 'Đậu phộng' }))
    await user.click(screen.getByRole('button', { name: 'Đậu phộng' })) // bỏ chọn lại
    await addIngredient(user, 'tô', 'Tôm')
    await addIngredient(user, 'cà', 'Cà chua')
    await user.selectOptions(screen.getByLabelText('Loại hạn chế của Tôm'), 'AVOID')
    await save(user)
    expect(await within(allergySection()).findByText('Đã lưu')).toBeInTheDocument()
    expect(me.updateAllergies).toHaveBeenCalledWith({
      allergyGroupIds: [1, 3],
      ingredientRestrictions: [{ ingredientId: 7, type: 'AVOID' }, { ingredientId: 8, type: 'ALLERGY' }],
    })
    const list = screen.getByRole('list', { name: 'Nguyên liệu hạn chế' })
    expect(within(list).getByLabelText('Loại hạn chế của Tôm')).toHaveValue('AVOID')
  })

  it('prefers the server name after save and retains it on a fresh page load', async () => {
    const user = userEvent.setup()
    const stored = { allergyGroupIds: [], ingredientRestrictions: [{ ingredientId: 7, type: 'ALLERGY', name: 'Tôm sú chuẩn hóa' }] }
    me.updateAllergies.mockResolvedValue(stored)
    await ready()
    await addIngredient(user, 'tô', 'Tôm')
    await save(user)
    expect(await screen.findByText('Tôm sú chuẩn hóa')).toBeInTheDocument()
    cleanup()
    me.getAllergies.mockResolvedValue(stored)
    renderPage()
    expect(await screen.findByText('Tôm sú chuẩn hóa')).toBeInTheDocument()
    expect(screen.queryByText('Nguyên liệu #7')).not.toBeInTheDocument()
  })

  it('does not allow the same ingredient twice', async () => {
    const user = userEvent.setup()
    await ready()
    await addIngredient(user, 'tô', 'Tôm')
    await addIngredient(user, 'tô', 'Tôm')
    expect(await within(allergySection()).findByText('Tôm đã có trong danh sách.')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Nguyên liệu hạn chế' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('removes an ingredient and saves empty arrays as [] when everything is cleared', async () => {
    const user = userEvent.setup()
    me.getAllergies.mockResolvedValue({ allergyGroupIds: [2], ingredientRestrictions: [{ ingredientId: 100, type: 'ALLERGY' }] })
    me.updateAllergies.mockResolvedValue(EMPTY_ALLERGIES)
    renderPage()
    await screen.findByRole('button', { name: 'Xóa Nguyên liệu #100' })
    await user.click(screen.getByRole('button', { name: 'Xóa Nguyên liệu #100' }))
    await user.click(screen.getByRole('button', { name: 'Đậu phộng' }))
    await save(user)
    await within(allergySection()).findByText('Đã lưu')
    expect(me.updateAllergies).toHaveBeenCalledWith({ allergyGroupIds: [], ingredientRestrictions: [] })
    expect(screen.getByText('Chưa có nguyên liệu nào trong danh sách.')).toBeInTheDocument()
  })

  it('saves and reloads the same lists', async () => {
    const user = userEvent.setup()
    let store = EMPTY_ALLERGIES
    me.getAllergies.mockImplementation(async () => store)
    me.updateAllergies.mockImplementation(async (input) => { store = { ...input }; return store })
    await ready()
    await user.click(screen.getByRole('button', { name: 'Sữa' }))
    await addIngredient(user, 'tô', 'Tôm')
    await save(user)
    await within(allergySection()).findByText('Đã lưu')
    cleanup()
    renderPage()
    expect(await screen.findByRole('button', { name: 'Sữa' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByLabelText('Loại hạn chế của Nguyên liệu #7')).toHaveValue('ALLERGY')
  })

  it('keeps the selection and shows the server message on 400', async () => {
    const user = userEvent.setup()
    me.updateAllergies.mockRejectedValue(apiError(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'allergy_group_ids', message: 'Có nhóm dị ứng không tồn tại' }] },
    }))
    await ready()
    await user.click(screen.getByRole('button', { name: 'Hải sản' }))
    await save(user)
    expect(await within(allergySection()).findByRole('alert')).toHaveTextContent('Có nhóm dị ứng không tồn tại')
    expect(screen.getByRole('button', { name: 'Hải sản' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(allergySection()).queryByText('Đã lưu')).not.toBeInTheDocument()
  })

  it('shows the PROFILE_NOT_FOUND message on 409 and keeps the selection', async () => {
    const user = userEvent.setup()
    me.updateAllergies.mockRejectedValue(apiError(409, { error: { code: 'PROFILE_NOT_FOUND', message: '' } }))
    await ready()
    await user.click(screen.getByRole('button', { name: 'Sữa' }))
    await save(user)
    expect(await within(allergySection()).findByText(/chưa có hồ sơ người dùng/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sữa' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('still lets the user save when the group list cannot load, keeping saved groups', async () => {
    const user = userEvent.setup()
    allergyGroups.list.mockRejectedValueOnce(apiError(404)).mockResolvedValueOnce(GROUPS)
    me.getAllergies.mockResolvedValue({ allergyGroupIds: [2], ingredientRestrictions: [] })
    me.updateAllergies.mockResolvedValue({ allergyGroupIds: [2], ingredientRestrictions: [] })
    renderPage()
    expect(await screen.findByText(/Chưa tải được danh sách nhóm dị ứng/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nhóm #2' })).toHaveAttribute('aria-pressed', 'true')
    await save(user)
    await within(allergySection()).findByText('Đã lưu')
    expect(me.updateAllergies).toHaveBeenCalledWith({ allergyGroupIds: [2], ingredientRestrictions: [] }) // không mất nhóm đã lưu
    await user.click(within(allergySection()).getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('button', { name: 'Đậu phộng' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Nhóm #2' })).not.toBeInTheDocument()
  })

  it('shows a retryable error when the allergy list fails to load', async () => {
    me.getAllergies.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(EMPTY_ALLERGIES)
    renderPage()
    expect(await screen.findByText(/Máy chủ đang gặp sự cố/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('button', { name: 'Hải sản' })).toBeInTheDocument()
  })
})

describe('ProfilePage preferences', () => {
  async function ready() {
    renderPage()
    await screen.findByRole('button', { name: 'Món nước' })
  }
  const save = (user) => user.click(within(preferencesSection()).getByRole('button', { name: 'Lưu sở thích' }))

  it('shows category and flavor options, toggles selections, saves, and reloads accurately', async () => {
    const user = userEvent.setup()
    let stored = EMPTY_PREFERENCES
    me.getPreferences.mockImplementation(async () => stored)
    me.updatePreferences.mockImplementation(async ({ attributeIds }) => {
      const sorted = [...attributeIds].sort((a, b) => a - b)
      stored = {
        attributeIds: sorted,
        attributes: sorted.map((id) => ATTRIBUTES.find((item) => item.id === id)).filter(Boolean),
      }
      return stored
    })

    await ready()
    const section = preferencesSection()
    await user.click(within(section).getByRole('button', { name: 'Món nước' }))
    await user.click(within(section).getByRole('button', { name: 'Cay' }))
    expect(within(section).getByRole('button', { name: 'Món nước' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(section).getByRole('button', { name: 'Cay' })).toHaveAttribute('aria-pressed', 'true')

    await save(user)
    await within(section).findByText('Đã lưu')
    expect(me.updatePreferences).toHaveBeenCalledWith({ attributeIds: [10, 20] })

    cleanup()
    renderPage()
    expect(await screen.findByRole('button', { name: 'Món nước' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Cay' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Món khô' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('allows clearing all selected preferences and saving an empty list', async () => {
    const user = userEvent.setup()
    me.getPreferences.mockResolvedValue({
      attributeIds: [10, 20],
      attributes: [ATTRIBUTES[0], ATTRIBUTES[2]],
    })
    me.updatePreferences.mockResolvedValue(EMPTY_PREFERENCES)

    await ready()
    const section = preferencesSection()
    await user.click(within(section).getByRole('button', { name: 'Bỏ chọn tất cả' }))
    expect(within(section).getByRole('button', { name: 'Món nước' })).toHaveAttribute('aria-pressed', 'false')
    await save(user)
    await within(section).findByText('Đã lưu')
    expect(me.updatePreferences).toHaveBeenCalledWith({ attributeIds: [] })
  })

  it('keeps saved canonical preference names and still allows saving when the attribute catalog fails to load', async () => {
    const user = userEvent.setup()
    dishAttributes.list.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(ATTRIBUTES)
    me.getPreferences.mockResolvedValue({
      attributeIds: [10],
      attributes: [{ id: 10, group: 'CATEGORY', name: 'Món nước' }],
    })
    me.updatePreferences.mockResolvedValue({
      attributeIds: [10],
      attributes: [{ id: 10, group: 'CATEGORY', name: 'Món nước' }],
    })

    renderPage()
    expect(await screen.findByText(/Chưa tải được danh mục loại món và khẩu vị/)).toBeInTheDocument()
    const section = preferencesSection()
    expect(within(section).getByRole('button', { name: 'Món nước' })).toHaveAttribute('aria-pressed', 'true')

    await save(user)
    await within(section).findByText('Đã lưu')
    expect(me.updatePreferences).toHaveBeenCalledWith({ attributeIds: [10] })

    await user.click(within(section).getByRole('button', { name: 'Thử lại' }))
    expect(await within(section).findByRole('button', { name: 'Cay' })).toBeInTheDocument()
  })

  it('keeps the selection and shows error messages on 400 or 500', async () => {
    const user = userEvent.setup()
    me.updatePreferences.mockRejectedValueOnce(apiError(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'attribute_ids', message: 'Mã thuộc tính không tồn tại' }] },
    }))
    await ready()
    const section = preferencesSection()
    await user.click(within(section).getByRole('button', { name: 'Thanh' }))
    await save(user)
    expect(await within(section).findByRole('alert')).toHaveTextContent('Mã thuộc tính không tồn tại')
    expect(within(section).getByRole('button', { name: 'Thanh' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a retryable error when loading saved preferences fails', async () => {
    me.getPreferences.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(EMPTY_PREFERENCES)
    renderPage()
    expect(await screen.findByText(/Máy chủ đang gặp sự cố/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('button', { name: 'Món nước' })).toBeInTheDocument()
  })
})
