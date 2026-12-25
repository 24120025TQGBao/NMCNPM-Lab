import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { posts, reviews } from '../../lib/api'
import ReviewFeed from '../community/ReviewFeed'
import RestaurantReviews from './RestaurantReviews'

vi.mock('../../lib/api', () => ({ posts: { list: vi.fn() }, reviews: { byRestaurant: vi.fn() } }))
beforeEach(() => vi.resetAllMocks())

const page = (ids, total) => ({
  data: ids.map((id) => ({ id, title: `Bài ${id}`, content: '', type: 'REVIEW' })),
  meta: { limit: 2, total },
})
const more = () => screen.queryByRole('button', { name: 'Xem thêm' })

it('tải thêm đánh giá của quán, loại trùng và dừng ở trang cuối', async () => {
  reviews.byRestaurant.mockResolvedValueOnce(page([1, 2], 4)).mockResolvedValueOnce(page([2, 3], 4))
  render(<RestaurantReviews restaurantId="7" />, { wrapper: MemoryRouter })
  await screen.findByText('Bài 1')
  await userEvent.click(more())
  await screen.findByText('Bài 3')
  expect(reviews.byRestaurant).toHaveBeenLastCalledWith('7', expect.objectContaining({ page: 2 }))
  expect(screen.getAllByRole('article')).toHaveLength(3)
  expect(screen.getByText('Bài 1')).toBeInTheDocument()
  expect(more()).toBeNull()
})

it('giữ bài cũ khi lỗi và thử lại đúng trang trong tab Quán ăn', async () => {
  posts.list.mockResolvedValueOnce(page([1, 2], 3))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page([3], 3))
  render(<ReviewFeed />, { wrapper: MemoryRouter })
  await screen.findByText('Bài 1')
  await userEvent.click(more())
  const retry = await screen.findByRole('button', { name: 'Thử lại' })
  expect(screen.getByText('Bài 2')).toBeInTheDocument()
  await userEvent.click(retry)
  await screen.findByText('Bài 3')
  expect(posts.list.mock.calls.map(([options]) => [options.type, options.page])).toEqual([
    ['REVIEW', 1], ['REVIEW', 2], ['REVIEW', 2],
  ])
  expect(screen.getAllByRole('article')).toHaveLength(3)
  expect(more()).toBeNull()
})

it('hủy yêu cầu đang tải và bắt đầu lại từ trang đầu khi đổi quán', async () => {
  reviews.byRestaurant.mockResolvedValueOnce(page([1, 2], 3))
    .mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(page([4], 1))
  const { rerender } = render(<RestaurantReviews restaurantId="7" />, { wrapper: MemoryRouter })
  await screen.findByText('Bài 1')
  await userEvent.click(more())
  expect(more()).toBeNull()
  const { signal } = reviews.byRestaurant.mock.calls[1][1]
  rerender(<RestaurantReviews restaurantId="8" />)
  await screen.findByText('Bài 4')
  expect(signal.aborted).toBe(true)
  expect(reviews.byRestaurant).toHaveBeenLastCalledWith('8', expect.objectContaining({ page: 1 }))
  expect(screen.queryByText('Bài 1')).toBeNull()
})
