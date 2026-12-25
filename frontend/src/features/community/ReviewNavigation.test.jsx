import { expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoutes } from '../../test/renderWithAuth'
import { posts, comments } from '../../lib/api'
import PostDetailPage from '../posts/PostDetailPage'
import CommunityPage from './CommunityPage'

vi.mock('../../lib/api', async (original) => ({
  ...(await original()),
  posts: { list: vi.fn(), get: vi.fn() },
  comments: { list: vi.fn() },
}))

it.each([
  ['Đánh giá quán phở', 'Về bảng tin'],
  [/^Xem (bài )?đánh giá$/, 'lịch sử trình duyệt'],
])('giữ tab Quán ăn khi mở bằng %s và quay về qua %s', async (link, method) => {
  const review = { id: 7, title: 'Đánh giá quán phở', type: 'REVIEW', content: '' }
  const meta = { limit: 20, total: 1 }
  posts.list.mockImplementation(async ({ type }) => ({ data: type === 'REVIEW' ? [review] : [], meta }))
  posts.get.mockResolvedValue(review)
  comments.list.mockResolvedValue({ data: [], meta: { ...meta, total: 0 } })
  const router = renderRoutes([
    { path: '/community', element: <CommunityPage /> },
    { path: '/posts/:id', element: <PostDetailPage /> },
  ], { initialEntry: '/community', authValue: { status: 'guest' } })
  await userEvent.click(screen.getByRole('tab', { name: 'Quán ăn' }))
  await userEvent.click(await screen.findByRole('link', { name: link }))
  const back = await screen.findByRole('link', { name: 'Về bảng tin' })
  expect(back).toHaveAttribute('href', '/community?type=REVIEW')
  if (method === 'Về bảng tin') await userEvent.click(back)
  else await act(() => router.navigate(-1))
  expect(await screen.findByRole('tab', { name: 'Quán ăn' })).toHaveAttribute('aria-selected', 'true')
  expect(await screen.findByRole('link', { name: review.title })).toBeInTheDocument()
})
