import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import CreateRestaurantPage from './CreateRestaurantPage'

vi.mock('../../components/map/BaseMap', () => ({ BaseMap: ({ markers }) => <div data-testid="map-markers">{JSON.stringify(markers)}</div> }))
vi.mock('../../lib/api', () => ({ restaurants: { create: vi.fn() } }))
const { restaurants } = await import('../../lib/api')

beforeEach(() => vi.clearAllMocks())

it('gửi tọa độ và giữ dữ liệu form khi API lỗi', async () => {
  restaurants.create.mockRejectedValue(new Error('Lỗi kết nối'))
  renderRoutes([{ path: '/restaurants/new', element: <CreateRestaurantPage /> }], { initialEntry: '/restaurants/new' })
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Tên quán'), 'Quán thử')
  await user.type(screen.getByLabelText('Địa chỉ'), '12 Đường A')
  await user.type(screen.getByLabelText('Vĩ độ'), '10.78')
  await user.type(screen.getByLabelText('Kinh độ'), '106.7')
  await user.click(screen.getByRole('button', { name: 'Thêm quán' }))
  await waitFor(() => expect(restaurants.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Quán thử', location: { lat: 10.78, lng: 106.7 }, confirm_not_duplicate: false })))
  expect(screen.getByLabelText('Tên quán')).toHaveValue('Quán thử')
  expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi kết nối')
})

it('giữ tọa độ 0 hợp lệ trên marker', async () => {
  renderRoutes([{ path: '/restaurants/new', element: <CreateRestaurantPage /> }], { initialEntry: '/restaurants/new' })
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Vĩ độ'), '0')
  await user.type(screen.getByLabelText('Kinh độ'), '106.69')
  expect(screen.getByTestId('map-markers')).toHaveTextContent('[{"lat":0,"lng":106.69}]')
  await user.clear(screen.getByLabelText('Vĩ độ'))
  await user.type(screen.getByLabelText('Vĩ độ'), '10.78')
  await user.clear(screen.getByLabelText('Kinh độ'))
  await user.type(screen.getByLabelText('Kinh độ'), '0')
  expect(screen.getByTestId('map-markers')).toHaveTextContent('[{"lat":10.78,"lng":0}]')
})
