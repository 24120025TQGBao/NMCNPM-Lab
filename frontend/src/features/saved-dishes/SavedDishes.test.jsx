import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { RequireAuth } from '../auth/RequireAuth'
import { SavedDishesProvider } from './SavedDishesProvider'
import { SaveDishButton } from './SaveDishButton'
import SavedDishesPage from '../../pages/SavedDishesPage'
import DishDetailPage from '../../pages/DishDetailPage'
import SearchPage from '../../pages/SearchPage'
import DishSuggestionCard from '../suggest/components/DishSuggestionCard'
import MatchDishCard from '../ingredient-match/components/MatchDishCard'
import { dishes, recipes, savedDishes } from '../../lib/api'
import { mapSavedDishList } from '../../lib/api/mappers'
import { configureMock, handleMockRequest, resetMock } from '../../lib/api/mock/server'

vi.mock('../../lib/supabase', () => ({ supabase: null }))

const MEMBER_AUTH = {
  status: 'member',
  isAuthenticated: true,
  user: { id: 'user-1' },
  profile: { ma_nd: 'user-1', ten_hien_thi: 'Minh', vai_tro: 'USER', trang_thai: 'ACTIVE' },
}

const GUEST_AUTH = {
  status: 'guest',
  isAuthenticated: false,
  user: null,
  profile: null,
}

function renderApp(routes, { authValue = MEMBER_AUTH, initialEntry = '/' } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] })
  render(
    <AuthContext.Provider value={authValue}>
      <SavedDishesProvider>
        <RouterProvider router={router} />
      </SavedDishesProvider>
    </AuthContext.Provider>,
  )
  return router
}

describe('FS01: Lưu, bỏ lưu món yêu thích (SaveDishButton + /saved)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetMock()
    configureMock({ latencyMs: 0 })
  })

  describe('Khách chưa đăng nhập bấm lưu thì chuyển sang trang đăng nhập', () => {
    it('bấm lưu trên chi tiết món chuyển hướng tới /login kèm redirectTo và không gọi API lưu', async () => {
      const user = userEvent.setup()
      const saveSpy = vi.spyOn(savedDishes, 'save')
      vi.spyOn(dishes, 'get').mockResolvedValue({
        id: 101,
        name: 'Phở bò',
        description: 'Nước dùng ngọt thanh.',
        imageUrl: null,
        cookTimeMinutes: 60,
      })
      vi.spyOn(recipes, 'listByDish').mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 12, total: 0 },
      })

      const router = renderApp(
        [
          { path: '/dishes/:id', element: <DishDetailPage /> },
          { path: '/login', element: <h1>Trang đăng nhập</h1> },
        ],
        { authValue: GUEST_AUTH, initialEntry: '/dishes/101' },
      )

      const saveBtn = await screen.findByRole('button', { name: 'Lưu Phở bò' })
      await user.click(saveBtn)

      expect(await screen.findByRole('heading', { name: 'Trang đăng nhập' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
      expect(router.state.location.search).toBe('?redirectTo=%2Fdishes%2F101')
      expect(saveSpy).not.toHaveBeenCalled()
    })

    it('bấm lưu trên thẻ món ở trang tìm kiếm, gợi ý và đối sánh đều chuyển đăng nhập', async () => {
      const user = userEvent.setup()
      const saveSpy = vi.spyOn(savedDishes, 'save')
      vi.spyOn(dishes, 'search').mockResolvedValue({
        data: [{ id: 102, name: 'Bún bò Huế', description: 'Cay đậm đà', imageUrl: null }],
        meta: { page: 1, limit: 12, total: 1 },
      })
      vi.spyOn(dishes, 'categories').mockResolvedValue([])

      const router = renderApp(
        [
          { path: '/search', element: <SearchPage /> },
          { path: '/login', element: <h1>Trang đăng nhập</h1> },
        ],
        { authValue: GUEST_AUTH, initialEntry: '/search?search=bun' },
      )

      await user.click(await screen.findByRole('button', { name: 'Lưu Bún bò Huế' }))
      expect(await screen.findByRole('heading', { name: 'Trang đăng nhập' })).toBeInTheDocument()
      expect(router.state.location.search).toBe('?redirectTo=%2Fsearch%3Fsearch%3Dbun')
      expect(saveSpy).not.toHaveBeenCalled()
    })

    it('bấm lưu trên DishSuggestionCard và MatchDishCard khi là khách đều chuyển đăng nhập', async () => {
      const user = userEvent.setup()
      const router1 = renderApp(
        [
          {
            path: '/goi-y',
            element: (
              <DishSuggestionCard
                dish={{ id: 103, name: 'Cơm tấm', shortDescription: 'Sườn nướng', imageUrl: null, tags: [] }}
                isSkipped={false}
              />
            ),
          },
          { path: '/login', element: <h1>Đăng nhập 1</h1> },
        ],
        { authValue: GUEST_AUTH, initialEntry: '/goi-y' },
      )

      await user.click(screen.getByRole('button', { name: 'Lưu Cơm tấm' }))
      expect(await screen.findByRole('heading', { name: 'Đăng nhập 1' })).toBeInTheDocument()
      expect(router1.state.location.search).toBe('?redirectTo=%2Fgoi-y')

      const router2 = renderApp(
        [
          {
            path: '/goi-y',
            element: (
              <MatchDishCard
                dish={{
                  id: 104,
                  name: 'Bánh mì',
                  imageUrl: null,
                  matchRatio: 0.8,
                  haveCount: 4,
                  totalCount: 5,
                  missing: [],
                  isIncomplete: false,
                }}
              />
            ),
          },
          { path: '/login', element: <h1>Đăng nhập 2</h1> },
        ],
        { authValue: GUEST_AUTH, initialEntry: '/goi-y?tab=nguyen-lieu' },
      )

      await user.click(screen.getByRole('button', { name: 'Lưu Bánh mì' }))
      expect(await screen.findByRole('heading', { name: 'Đăng nhập 2' })).toBeInTheDocument()
      expect(router2.state.location.search).toBe('?redirectTo=%2Fgoi-y%3Ftab%3Dnguyen-lieu')
    })

    it('khách mở thẳng /saved bị chặn bởi RequireAuth và chuyển tới /login?redirectTo=%2Fsaved', async () => {
      const router = renderApp(
        [
          { path: '/login', element: <h1>Trang đăng nhập</h1> },
          { element: <RequireAuth />, children: [{ path: '/saved', element: <SavedDishesPage /> }] },
        ],
        { authValue: GUEST_AUTH, initialEntry: '/saved' },
      )

      expect(await screen.findByRole('heading', { name: 'Trang đăng nhập' })).toBeInTheDocument()
      expect(router.state.location.search).toBe('?redirectTo=%2Fsaved')
    })
  })

  describe('Thành viên lưu và bỏ lưu món, chống trùng trong danh sách', () => {
    it('lưu và bỏ lưu trên chi tiết món cập nhật trạng thái nút và gọi đúng API', async () => {
      const user = userEvent.setup()
      vi.spyOn(savedDishes, 'list').mockResolvedValue([])
      const saveSpy = vi.spyOn(savedDishes, 'save').mockResolvedValue({
        dishId: 101,
        name: 'Phở bò',
        imageUrl: null,
        unavailable: false,
      })
      const removeSpy = vi.spyOn(savedDishes, 'remove').mockResolvedValue(undefined)
      vi.spyOn(dishes, 'get').mockResolvedValue({
        id: 101,
        name: 'Phở bò',
        description: 'Phở truyền thống',
        imageUrl: null,
        cookTimeMinutes: 60,
      })
      vi.spyOn(recipes, 'listByDish').mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 12, total: 0 },
      })

      renderApp([{ path: '/dishes/:id', element: <DishDetailPage /> }], {
        authValue: MEMBER_AUTH,
        initialEntry: '/dishes/101',
      })

      const saveBtn = await screen.findByRole('button', { name: 'Lưu Phở bò' })
      expect(saveBtn).toHaveAttribute('aria-pressed', 'false')

      await user.click(saveBtn)
      await waitFor(() => expect(saveSpy).toHaveBeenCalledWith(101))
      const savedBtn = await screen.findByRole('button', { name: 'Bỏ lưu Phở bò' })
      expect(savedBtn).toHaveAttribute('aria-pressed', 'true')
      expect(savedBtn).toHaveTextContent('Đã lưu')

      await user.click(savedBtn)
      await waitFor(() => expect(removeSpy).toHaveBeenCalledWith(101))
      expect(await screen.findByRole('button', { name: 'Lưu Phở bò' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('mỗi món chỉ xuất hiện một lần trong danh sách dù dữ liệu trả về có trùng', async () => {
      vi.spyOn(savedDishes, 'list').mockResolvedValue([
        { dishId: 101, name: 'Phở bò', imageUrl: null, unavailable: false },
        { dishId: 101, name: 'Phở bò', imageUrl: null, unavailable: false },
        { dishId: 102, name: 'Bún bò Huế', imageUrl: null, unavailable: false },
      ])

      renderApp([{ path: '/saved', element: <SavedDishesPage /> }], {
        authValue: MEMBER_AUTH,
        initialEntry: '/saved',
      })

      expect(await screen.findByText('Đã lưu 2 món ăn')).toBeInTheDocument()
      expect(screen.getAllByRole('heading', { name: 'Phở bò' })).toHaveLength(1)
      expect(screen.getAllByRole('heading', { name: 'Bún bò Huế' })).toHaveLength(1)
    })

    it('hiện thông báo lỗi thân thiện khi thao tác lưu thất bại mà không lộ lỗi kỹ thuật', async () => {
      const user = userEvent.setup()
      vi.spyOn(savedDishes, 'list').mockResolvedValue([])
      vi.spyOn(savedDishes, 'save').mockRejectedValue(new Error('SQL constraint crash'))

      renderApp(
        [{ path: '/test', element: <SaveDishButton dish={{ id: 101, name: 'Phở bò', imageUrl: null }} /> }],
        { authValue: MEMBER_AUTH, initialEntry: '/test' },
      )

      await user.click(screen.getByRole('button', { name: 'Lưu Phở bò' }))
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Không thể lưu món ăn')
      expect(alert).not.toHaveTextContent('SQL')
    })
  })

  describe('Trang /saved (SavedDishesPage)', () => {
    it('hiển thị món đã lưu và món đã bị xóa hiện "Không còn tồn tại" kèm nút "Bỏ lưu" hoạt động', async () => {
      const user = userEvent.setup()
      vi.spyOn(savedDishes, 'list').mockResolvedValue([
        { dishId: 101, name: 'Phở bò', imageUrl: null, unavailable: false },
        { dishId: 999, name: null, imageUrl: null, unavailable: true },
      ])
      const removeSpy = vi.spyOn(savedDishes, 'remove').mockResolvedValue(undefined)

      renderApp(
        [
          { path: '/saved', element: <SavedDishesPage /> },
          { path: '/dishes/:id', element: <h1>Chi tiết món</h1> },
        ],
        { authValue: MEMBER_AUTH, initialEntry: '/saved' },
      )

      expect(await screen.findByRole('heading', { name: 'Phở bò' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Phở bò/ })).toHaveAttribute('href', '/dishes/101')

      const unavailableHeading = screen.getByRole('heading', { name: 'Không còn tồn tại' })
      const unavailableCard = unavailableHeading.closest('li')
      expect(within(unavailableCard).queryByRole('link')).not.toBeInTheDocument()

      await user.click(within(unavailableCard).getByRole('button', { name: 'Bỏ lưu' }))
      await waitFor(() => expect(removeSpy).toHaveBeenCalledWith(999))
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Không còn tồn tại' })).not.toBeInTheDocument())
      expect(screen.getByText('Đã lưu 1 món ăn')).toBeInTheDocument()
    })

    it('hiển thị trạng thái rỗng và đường dẫn khám phá khi chưa lưu món nào', async () => {
      vi.spyOn(savedDishes, 'list').mockResolvedValue([])

      renderApp([{ path: '/saved', element: <SavedDishesPage /> }], {
        authValue: MEMBER_AUTH,
        initialEntry: '/saved',
      })

      expect(await screen.findByRole('heading', { name: 'Chưa có món nào được lưu' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Khám phá món ăn' })).toHaveAttribute('href', '/search')
    })

    it('hiển thị lỗi và cho phép thử lại khi tải danh sách thất bại', async () => {
      const user = userEvent.setup()
      const listSpy = vi.spyOn(savedDishes, 'list')
        .mockRejectedValueOnce(new Error('internal postgres timeout'))
        .mockResolvedValueOnce([{ dishId: 101, name: 'Phở bò', imageUrl: null, unavailable: false }])

      renderApp([{ path: '/saved', element: <SavedDishesPage /> }], {
        authValue: MEMBER_AUTH,
        initialEntry: '/saved',
      })

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Không tải được danh sách món đã lưu')
      expect(alert).not.toHaveTextContent('postgres')

      await user.click(screen.getByRole('button', { name: 'Thử lại' }))
      expect(await screen.findByRole('heading', { name: 'Phở bò' })).toBeInTheDocument()
      expect(listSpy).toHaveBeenCalledTimes(2)
    })
  })

  describe('Mapper và mock server cho /me/saved-dishes', () => {
    it('mapSavedDishList loại trùng và ẩn tên/ảnh khi unavailable = true', () => {
      const mapped = mapSavedDishList({
        data: [
          { dish_id: 12, name: 'Canh chua', image_url: 'https://img/12.jpg', unavailable: false },
          { dish_id: 12, name: 'Canh chua', image_url: 'https://img/12.jpg', unavailable: false },
          { dish_id: 88, name: 'Món ẩn', image_url: 'https://img/88.jpg', unavailable: true },
        ],
      })
      expect(mapped).toEqual([
        { dishId: 12, name: 'Canh chua', imageUrl: 'https://img/12.jpg', unavailable: false },
        { dishId: 88, name: null, imageUrl: null, unavailable: true },
      ])
    })

    it('mock server lưu idempotent (201 rồi 200), không trùng và bỏ lưu trả 204', async () => {
      const alice = { authenticated: true, userId: 'user-alice', displayName: 'Alice' }
      expect((await handleMockRequest({ method: 'GET', path: '/me/saved-dishes' })).status).toBe(401)

      const first = await handleMockRequest({ method: 'PUT', path: '/me/saved-dishes/101', session: alice })
      expect(first.status).toBe(201)
      const second = await handleMockRequest({ method: 'PUT', path: '/me/saved-dishes/101', session: alice })
      expect(second.status).toBe(200)

      const list = await handleMockRequest({ method: 'GET', path: '/me/saved-dishes', session: alice })
      expect(list.status).toBe(200)
      expect(list.body.data).toHaveLength(1)
      expect(list.body.data[0]).toMatchObject({ dish_id: 101, name: 'Phở bò', unavailable: false })

      const removed = await handleMockRequest({ method: 'DELETE', path: '/me/saved-dishes/101', session: alice })
      expect(removed.status).toBe(204)

      const after = await handleMockRequest({ method: 'GET', path: '/me/saved-dishes', session: alice })
      expect(after.body.data).toEqual([])
    })
  })
})
