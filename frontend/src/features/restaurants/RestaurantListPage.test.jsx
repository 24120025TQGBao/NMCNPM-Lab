import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import { RequireAuth } from '../auth/RequireAuth'
import RestaurantListPage from './RestaurantListPage'
import RestaurantDetailPage from './RestaurantDetailPage'

vi.mock('../../components/map/BaseMap', () => ({ BaseMap: ({ markers }) => <output data-testid="markers">{JSON.stringify(markers)}</output> }))
vi.mock('../../lib/api', () => ({ restaurantsRead: { list: vi.fn(), detail: vi.fn() }, reviews: { byRestaurant: vi.fn() } }))
const { restaurantsRead, reviews } = await import('../../lib/api')

beforeEach(() => {
  vi.clearAllMocks()
  reviews.byRestaurant.mockResolvedValue({ data: [], meta: { total: 0 } })
})

it('đọc quán theo món, hiện marker đúng và giữ bộ lọc khi quay lại', async () => {
  restaurantsRead.list.mockResolvedValue({ data: [{ id: 9, name: 'Quán A', address: '12 Đường A', location: { lat: 0, lng: 106.7 }, price: 40000, distance_m: 10 }], meta: { total: 1 } })
  restaurantsRead.detail.mockResolvedValue({ id: 9, name: 'Quán A', address: '12 Đường A', location: { lat: 0, lng: 106.7 }, menu: [{ dish: { id: 3, name: 'Phở bò' }, price: 40000 }] })
  renderRoutes([
    { path: '/restaurants', element: <RestaurantListPage /> },
    { path: '/restaurants/:id', element: <RestaurantDetailPage /> },
  ], { initialEntry: '/restaurants?dish_id=3&price_max=50000', authValue: { status: 'guest' } })
  expect(await screen.findByText('Quán A')).toBeInTheDocument()
  expect(screen.getByTestId('markers')).toHaveTextContent('[{"lat":0,"lng":106.7}]')
  expect(restaurantsRead.list).toHaveBeenCalledWith(expect.objectContaining({ dishId: '3', priceMax: '50000' }))
  await userEvent.click(screen.getByRole('link', { name: 'Xem quán' }))
  expect(await screen.findByText('Phở bò · 40.000 ₫')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Quay lại danh sách quán' }))
  await waitFor(() => expect(screen.getByLabelText('Giá đến (₫)')).toHaveValue(50000))
})

it('bỏ tọa độ còn thiếu và bán kính khỏi request khi mở URL có một tọa độ', async () => {
  restaurantsRead.list.mockResolvedValue({ data: [], meta: { total: 0 } })
  renderRoutes([{ path: '/restaurants', element: <RestaurantListPage /> }], {
    initialEntry: '/restaurants?dish_id=3&lat=0&radius_m=500&price_max=50000',
    authValue: { status: 'guest' },
  })
  expect(await screen.findByText('Chưa tìm thấy quán phù hợp.')).toBeInTheDocument()
  expect(restaurantsRead.list).toHaveBeenCalledWith(expect.objectContaining({
    dishId: '3', lat: undefined, lng: undefined, radiusM: undefined, priceMax: '50000',
  }))
})

it('xóa cả hai ô tọa độ thì bỏ lọc vị trí và giữ bộ lọc giá', async () => {
  const user = userEvent.setup()
  restaurantsRead.list.mockImplementation(async ({ lat }) => ({
    data: [{ id: 9, name: lat === undefined ? 'Quán không lọc vị trí' : 'Quán gần' }],
    meta: { total: 1 },
  }))
  const router = renderRoutes([{ path: '/restaurants', element: <RestaurantListPage /> }], {
    initialEntry: '/restaurants?dish_id=3&lat=0&lng=106.7&radius_m=500&price_max=50000',
    authValue: { status: 'guest' },
  })
  await screen.findByText('Quán gần')
  expect(restaurantsRead.list).toHaveBeenLastCalledWith(expect.objectContaining({ lat: '0', lng: '106.7', radiusM: '500' }))

  await user.clear(screen.getByLabelText('Vĩ độ'))
  await user.clear(screen.getByLabelText('Kinh độ'))

  expect(await screen.findByText('Quán không lọc vị trí')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?dish_id=3&price_max=50000')
  expect(screen.getByLabelText('Giá đến (₫)')).toHaveValue(50000)
  for (const [{ lat, lng, radiusM }] of restaurantsRead.list.mock.calls) {
    expect(Boolean(lat)).toBe(Boolean(lng))
    if (!lat) expect(radiusM).toBeUndefined()
  }
})

it('khách chọn Thêm quán từ danh sách trống và được chuyển tới đăng nhập với đường dẫn quay lại', async () => {
  restaurantsRead.list.mockResolvedValue({ data: [], meta: { total: 0 } })
  const router = renderRoutes([
    { path: '/restaurants', element: <RestaurantListPage /> },
    { element: <RequireAuth />, children: [{ path: '/restaurants/new', element: <p>Tạo quán</p> }] },
    { path: '/login', element: <p>Đăng nhập</p> },
  ], { initialEntry: '/restaurants', authValue: { status: 'guest' } })
  await screen.findByText('Chưa tìm thấy quán phù hợp.')
  expect(screen.queryByRole('link', { name: 'Quán của tôi' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Thêm quán' }))
  await screen.findByText('Đăng nhập')
  expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/restaurants/new')
})

it('thành viên có thể mở Quán của tôi hoặc Thêm quán từ danh sách', async () => {
  restaurantsRead.list.mockResolvedValue({ data: [], meta: { total: 0 } })
  renderRoutes([{ path: '/restaurants', element: <RestaurantListPage /> }], {
    initialEntry: '/restaurants', authValue: { status: 'member', user: { id: 'a' } },
  })
  await screen.findByText('Chưa tìm thấy quán phù hợp.')
  expect(screen.getByRole('link', { name: 'Quán của tôi' })).toHaveAttribute('href', '/me/restaurants')
  expect(screen.getByRole('link', { name: 'Thêm quán' })).toHaveAttribute('href', '/restaurants/new')
})

it.each([
  ['member', 'a', 'a', 'ACTIVE', true],
  ['guest', null, 'a', 'ACTIVE', false],
  ['member', 'b', 'a', 'ACTIVE', false],
  ['member', 'a', null, 'ACTIVE', false],
  ['member', 'a', 'a', 'HIDDEN', false],
  ['blocked', 'a', 'a', 'ACTIVE', false],
])('quyền quản lý thực đơn khi phiên %s, người xem %s, chủ %s, quán %s', async (status, viewer, owner, state, allowed) => {
  restaurantsRead.detail.mockResolvedValue({
    id: 9, name: 'Quán A', status: state, owner: owner ? { id: owner } : null, menu: [],
  })
  renderRoutes([{ path: '/restaurants/:id', element: <RestaurantDetailPage /> }], {
    initialEntry: '/restaurants/9', authValue: { status, user: viewer ? { id: viewer } : null },
  })
  await screen.findByText('Quán A')
  const link = screen.queryByRole('link', { name: 'Quản lý thực đơn' })
  if (allowed) expect(link).toHaveAttribute('href', '/me/restaurants/9/menu')
  else expect(link).not.toBeInTheDocument()
})

afterEach(() => vi.unstubAllGlobals())

async function startLocation() {
  const getCurrentPosition = vi.fn()
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  restaurantsRead.list.mockResolvedValue({ data: [{ id: 9, name: 'Quán A' }] })
  const router = renderRoutes([
    { path: '/restaurants', element: <RestaurantListPage /> },
    { path: '/restaurants/:id', element: <p>Chi tiết</p> },
  ], { initialEntry: '/restaurants', authValue: { status: 'guest' } })
  await screen.findByText('Quán A')
  await userEvent.click(screen.getByRole('button', { name: 'Dùng vị trí hiện tại' }))
  const [success, failure] = getCurrentPosition.mock.calls[0]
  const finish = () => act(async () => success({ coords: { latitude: 0, longitude: 106 } }))
  return { router, finish, failure }
}

it('giữ giá vừa nhập khi GPS trả về và chỉ bật bán kính khi đủ tọa độ', async () => {
  const { finish } = await startLocation()
  const radius = screen.getByLabelText('Bán kính (m)')
  expect(radius).toBeDisabled()
  expect(radius).toHaveAccessibleDescription(/Cần đủ vĩ độ và kinh độ/)
  await userEvent.type(screen.getByLabelText('Giá đến (₫)'), '40000')
  await finish()
  expect(radius).toBeEnabled()
  expect(restaurantsRead.list).toHaveBeenLastCalledWith(expect.objectContaining({
    lat: '0', lng: '106', priceMax: '40000',
  }))
  await userEvent.clear(screen.getByLabelText('Vĩ độ'))
  expect(radius).toBeDisabled()
})

it('GPS trả về sau khi mở chi tiết không thay đổi đường dẫn quay lại', async () => {
  const { router, finish } = await startLocation()
  await userEvent.click(screen.getByRole('link', { name: 'Xem quán' }))
  await screen.findByText('Chi tiết')
  const before = router.state.location
  await finish()
  expect(router.state.location).toEqual(before)
})

it.each(['success', 'failure'])('bỏ qua GPS %s khi đã nhập tay', async (result) => {
  const { finish, failure } = await startLocation()
  await userEvent.type(screen.getByLabelText('Vĩ độ'), '12')
  if (result === 'success') await finish()
  else await act(async () => failure())
  expect(screen.getByLabelText('Vĩ độ')).toHaveValue(12)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Dùng vị trí hiện tại' })).toBeEnabled()
})
