import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import CreateReviewPage from './CreateReviewPage'

vi.mock('../../lib/api', () => ({ reviews: { create: vi.fn() }, dishes: { list: vi.fn() } }))
const { reviews, dishes } = await import('../../lib/api')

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
