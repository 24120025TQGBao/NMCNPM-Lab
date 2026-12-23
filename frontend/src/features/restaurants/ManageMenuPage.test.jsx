import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import ManageMenuPage from './ManageMenuPage'

vi.mock('../../lib/api', () => ({ restaurants: { detail: vi.fn(), setMenuPrice: vi.fn(), removeMenuItem: vi.fn() }, dishes: { list: vi.fn() } }))
const { restaurants, dishes } = await import('../../lib/api')
const ownerId = 'owner-12'
const restaurant = {
  id: 12, name: 'Quán A', status: 'ACTIVE', owner: { id: ownerId },
  menu: [{ dish: { id: 3, name: 'Phở bò' }, price: 50000 }],
}

function renderMenu(viewerId) {
  return renderRoutes([{ path: '/me/restaurants/:id/menu', element: <ManageMenuPage /> }], {
    initialEntry: '/me/restaurants/12/menu',
    authValue: { status: 'member', user: { id: viewerId } },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  restaurants.detail.mockResolvedValue(restaurant)
  dishes.list.mockResolvedValue({ data: [{ id: 3, name: 'Phở bò' }], meta: { total: 1 } })
  restaurants.setMenuPrice.mockResolvedValue({ dish: { id: 3, name: 'Phở bò' }, price: 65000 })
})

it('cho chủ quán sửa giá món từ thực đơn', async () => {
  renderMenu(ownerId)
  expect(await screen.findByText('Phở bò · 50.000 ₫')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Sửa giá' }))
  const price = screen.getByLabelText('Giá bán (₫)')
  await userEvent.clear(price)
  await userEvent.type(price, '65000')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu giá' }))
  expect(await screen.findByText('Phở bò · 65.000 ₫')).toBeInTheDocument()
  expect(restaurants.setMenuPrice).toHaveBeenCalledWith('12', 3, 65000)
})

it('ẩn phần chỉnh sửa khi thành viên mở trực tiếp URL quản lý quán của người khác', async () => {
  renderMenu('another-member')
  expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền quản lý thực đơn quán này.')
  expect(screen.queryByRole('button', { name: 'Sửa giá' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xóa món' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Lưu giá' })).not.toBeInTheDocument()
  expect(dishes.list).not.toHaveBeenCalled()
  expect(restaurants.setMenuPrice).not.toHaveBeenCalled()
  expect(restaurants.removeMenuItem).not.toHaveBeenCalled()
})

it('ẩn form nếu API không xác nhận được chủ quán', async () => {
  restaurants.detail.mockResolvedValue({ ...restaurant, owner: null })
  renderMenu(ownerId)
  expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền quản lý thực đơn quán này.')
  expect(screen.queryByRole('button', { name: 'Lưu giá' })).not.toBeInTheDocument()
})

it('ẩn form với quán đang bị ẩn dù người dùng là chủ quán', async () => {
  restaurants.detail.mockResolvedValue({ ...restaurant, status: 'HIDDEN' })
  renderMenu(ownerId)
  expect(await screen.findByRole('alert')).toHaveTextContent('Quán đang bị ẩn nên chưa thể quản lý thực đơn.')
  expect(screen.queryByRole('button', { name: 'Lưu giá' })).not.toBeInTheDocument()
})
