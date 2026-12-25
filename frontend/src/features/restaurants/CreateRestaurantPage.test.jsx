import { beforeEach, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import CreateRestaurantPage from './CreateRestaurantPage'

vi.mock('../../components/map/BaseMap', () => ({ BaseMap: ({ markers, onMapClick }) => <>
  <div data-testid="map-markers">{JSON.stringify(markers)}</div>
  <button type="button" onClick={() => onMapClick({ lat: 11, lng: 107 })}>Chọn điểm</button>
</> }))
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

const suspected = {
  code: 'RESTAURANT_DUPLICATE_SUSPECTED',
  candidates: [{ id: 9, name: 'Quán A', address: '12 Đường A' }],
}

async function submitRestaurant() {
  renderRoutes([{ path: '/restaurants/new', element: <CreateRestaurantPage /> }], { initialEntry: '/restaurants/new' })
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Tên quán'), 'Quán A')
  await user.type(screen.getByLabelText('Địa chỉ'), '12 Đường A')
  await user.click(screen.getByText('Chọn điểm'))
  await user.click(screen.getByRole('button', { name: 'Thêm quán' }))
  return user
}

it.each(['Tên quán', 'Vĩ độ', 'Kinh độ', 'Địa chỉ'])('kiểm tra trùng lại khi sửa %s', async (label) => {
  restaurants.create.mockRejectedValue(suspected)
  const user = await submitRestaurant()
  await screen.findByText('Vẫn thêm mới')
  await user.type(screen.getByLabelText(label), label.endsWith('độ') ? '.5' : ' mới')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByText('Vẫn thêm mới')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Thêm quán' }))
  expect(restaurants.create).toHaveBeenLastCalledWith(expect.objectContaining({ confirm_not_duplicate: false }))
  await user.click(await screen.findByText('Vẫn thêm mới'))
  expect(restaurants.create).toHaveBeenLastCalledWith(expect.objectContaining({ confirm_not_duplicate: true }))
})

it('bỏ lỗi trùng chính xác khi chọn điểm khác trên bản đồ', async () => {
  restaurants.create.mockRejectedValue({ code: 'RESTAURANT_ALREADY_EXISTS' })
  const user = await submitRestaurant()
  await screen.findByText('Quán cùng tên và vị trí đã tồn tại.')
  await user.type(screen.getByLabelText('Vĩ độ'), '.5')
  await user.click(screen.getByRole('button', { name: 'Thêm quán' }))
  await screen.findByRole('alert')
  await user.click(screen.getByText('Chọn điểm'))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('không hiện cảnh báo trùng trả về muộn sau khi đã đổi tên', async () => {
  let reject
  restaurants.create.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
  const user = await submitRestaurant()
  await user.type(screen.getByLabelText('Tên quán'), ' mới')
  await act(async () => reject(suspected))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByText('Vẫn thêm mới')).not.toBeInTheDocument()
})
