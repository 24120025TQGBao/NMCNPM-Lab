import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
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
  ], { initialEntry: '/restaurants?dish_id=3&price_max=50000' })
  expect(await screen.findByText('Quán A')).toBeInTheDocument()
  expect(screen.getByTestId('markers')).toHaveTextContent('[{"lat":0,"lng":106.7}]')
  expect(restaurantsRead.list).toHaveBeenCalledWith(expect.objectContaining({ dishId: '3', priceMax: '50000' }))
  await userEvent.click(screen.getByRole('link', { name: 'Xem quán' }))
  expect(await screen.findByText('Phở bò · 40.000 ₫')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Quay lại danh sách quán' }))
  await waitFor(() => expect(screen.getByLabelText('Giá đến (₫)')).toHaveValue(50000))
})
