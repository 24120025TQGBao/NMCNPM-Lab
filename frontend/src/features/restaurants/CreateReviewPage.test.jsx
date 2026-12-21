import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import CreateReviewPage from './CreateReviewPage'

vi.mock('../../lib/api', () => ({
  reviews: { create: vi.fn() },
  dishes: { list: vi.fn() },
  restaurantsRead: { list: vi.fn() },
}))
const { reviews, dishes, restaurantsRead } = await import('../../lib/api')

beforeEach(() => {
  vi.clearAllMocks()
  dishes.list.mockResolvedValue({ data: [], meta: { total: 0 } })
  reviews.create.mockResolvedValue({ id: 88 })
})

it('bắt buộc chọn quán trước khi đăng đánh giá', async () => {
  renderRoutes([{ path: '/reviews/new', element: <CreateReviewPage /> }], { initialEntry: '/reviews/new' })
  await userEvent.type(screen.getByLabelText('Tiêu đề'), 'Đánh giá quán')
  await userEvent.type(screen.getByLabelText('Nhận xét'), 'Phục vụ tốt')
  await userEvent.click(screen.getByRole('button', { name: 'Đăng đánh giá' }))
  expect(screen.getByText('Bạn cần chọn quán trước khi gửi đánh giá.')).toBeInTheDocument()
  expect(reviews.create).not.toHaveBeenCalled()
})

it('gửi bài REVIEW có quán, điểm và giá theo contract', async () => {
  renderRoutes([
    { path: '/reviews/new', element: <CreateReviewPage /> },
    { path: '/posts/:id', element: <p>Đã đăng</p> },
  ], { initialEntry: '/reviews/new?restaurant_id=12&restaurant_name=Qu%C3%A1n%20A' })
  await userEvent.type(screen.getByLabelText('Tiêu đề'), 'Đánh giá quán')
  await userEvent.type(screen.getByLabelText('Nhận xét'), 'Phục vụ tốt')
  await userEvent.selectOptions(screen.getByLabelText('Số sao'), '4')
  await userEvent.type(screen.getByLabelText('Giá đã trả (₫, nếu có)'), '65000')
  await userEvent.click(screen.getByRole('button', { name: 'Đăng đánh giá' }))
  expect(await screen.findByText('Đã đăng')).toBeInTheDocument()
  expect(reviews.create).toHaveBeenCalledWith({ restaurant_id: 12, title: 'Đánh giá quán', content: 'Phục vụ tốt', rating: 4, dish_id: null, price_paid: 65000 })
})

it('tìm quán theo tên, chọn kết quả ở trang sau và gửi đúng quán', async () => {
  const user = userEvent.setup()
  restaurantsRead.list.mockResolvedValueOnce({
    data: [{ id: 12, name: 'Quán A' }], meta: { total: 21 },
  }).mockResolvedValueOnce({
    data: [{ id: 24, name: 'Quán B', address: '2 Nguyễn Huệ' }], meta: { total: 21 },
  })
  renderRoutes([
    { path: '/reviews/new', element: <CreateReviewPage /> },
    { path: '/posts/:id', element: <p>Đã đăng</p> },
  ], { initialEntry: '/reviews/new' })
  await user.type(screen.getByRole('searchbox', { name: 'Tìm quán theo tên' }), 'Quán')
  await user.click(await screen.findByRole('button', { name: 'Quán ở trang sau' }))
  await screen.findByRole('option', { name: 'Quán B · 2 Nguyễn Huệ' })
  expect(restaurantsRead.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'Quán', page: 2 }))
  await user.selectOptions(screen.getByLabelText('Chọn quán'), '24')
  await user.type(screen.getByLabelText('Tiêu đề'), 'Đánh giá quán')
  await user.type(screen.getByLabelText('Nhận xét'), 'Phục vụ tốt')
  await user.click(screen.getByRole('button', { name: 'Đăng đánh giá' }))
  expect(await screen.findByText('Đã đăng')).toBeInTheDocument()
  expect(reviews.create).toHaveBeenCalledWith(expect.objectContaining({ restaurant_id: 24 }))
})
