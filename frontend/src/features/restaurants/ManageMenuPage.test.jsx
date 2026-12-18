import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import ManageMenuPage from './ManageMenuPage'

vi.mock('../../lib/api', () => ({ restaurants: { detail: vi.fn(), setMenuPrice: vi.fn(), removeMenuItem: vi.fn() }, dishes: { list: vi.fn() } }))
const { restaurants, dishes } = await import('../../lib/api')

beforeEach(() => {
  vi.clearAllMocks()
  restaurants.detail.mockResolvedValue({ id: 12, name: 'Quán A', menu: [{ dish: { id: 3, name: 'Phở bò' }, price: 50000 }] })
  dishes.list.mockResolvedValue({ data: [{ id: 3, name: 'Phở bò' }], meta: { total: 1 } })
  restaurants.setMenuPrice.mockResolvedValue({ dish: { id: 3, name: 'Phở bò' }, price: 65000 })
})

it('cho chủ quán sửa giá món từ thực đơn', async () => {
  renderRoutes([{ path: '/me/restaurants/:id/menu', element: <ManageMenuPage /> }], { initialEntry: '/me/restaurants/12/menu' })
  expect(await screen.findByText('Phở bò · 50.000 ₫')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Sửa giá' }))
  const price = screen.getByLabelText('Giá bán (₫)')
  await userEvent.clear(price)
  await userEvent.type(price, '65000')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu giá' }))
  expect(await screen.findByText('Phở bò · 65.000 ₫')).toBeInTheDocument()
  expect(restaurants.setMenuPrice).toHaveBeenCalledWith('12', 3, 65000)
})
