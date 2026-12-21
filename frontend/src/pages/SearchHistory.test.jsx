import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../features/auth/AuthContext'
import { AllergyFilterContext, defaultAllergyFilter } from '../features/allergy/allergyFilterContext'
import { dishes } from '../lib/api'
import SearchPage from './SearchPage'

vi.mock('../lib/api', () => ({
  dishes: { search: vi.fn(), categories: vi.fn() },
  allergyGroups: { list: async () => [{ id: 7, name: 'Trứng' }, { id: 9, name: 'Sữa' }] },
}))

const page = (userId) => (
  <AuthContext.Provider value={{ user: userId ? { id: userId } : null }}>
    <MemoryRouter initialEntries={['/search?flavor=CAY&page=2']}><SearchPage /></MemoryRouter>
  </AuthContext.Provider>
)
const history = () => screen.queryByRole('group', { name: 'Tìm kiếm gần đây' })
const box = () => screen.getByRole('searchbox')
async function submit(user, text) {
  await user.clear(box())
  await user.type(box(), text + '{Enter}')
  await screen.findByText('Không tìm thấy món phù hợp')
}

beforeEach(() => {
  localStorage.clear()
  dishes.search.mockReset().mockResolvedValue({ data: [], meta: { total: 0 } })
  dishes.categories.mockResolvedValue([{ code: 'MON_NUOC', name: 'Món nước' }])
})
afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

it('keeps all criteria on empty results, restores a keyword without submitting or dropping filters', async () => {
  const user = userEvent.setup()
  render(page())
  await screen.findByRole('option', { name: 'Món nước' })
  await user.selectOptions(screen.getByLabelText('Loại món'), 'MON_NUOC')
  await user.selectOptions(screen.getByLabelText('Thời gian chế biến'), '30')
  await user.type(box(), ' phở ')
  expect(history()).toBeNull()
  await user.keyboard('{Enter}')
  await screen.findByText('Không tìm thấy món phù hợp')
  expect(dishes.search).toHaveBeenLastCalledWith(expect.objectContaining({
    search: 'phở', category: 'MON_NUOC', flavor: 'CAY', maxCookTime: '30', page: 1,
  }))
  const count = dishes.search.mock.calls.length
  await user.clear(box())
  await user.click(within(history()).getByText('phở'))
  expect(box()).toHaveValue('phở')
  expect(screen.getByLabelText('Khẩu vị')).toHaveValue('CAY')
  expect(screen.getByLabelText('Loại món')).toHaveValue('MON_NUOC')
  expect(screen.getByLabelText('Thời gian chế biến')).toHaveValue('30')
  await user.click(screen.getByText('Xóa lịch sử'))
  expect(history()).toBeNull()
  expect(box()).toHaveValue('phở')
  expect(dishes.search).toHaveBeenCalledTimes(count)
})

it('keeps five unique submitted terms in recency order across remounts and forgets them on clear', async () => {
  const user = userEvent.setup()
  const first = render(page())
  for (const t of ['mì', 'gà', 'bún', 'cá', 'tôm', 'cơm', ' GÀ ', '  ']) await submit(user, t)
  first.unmount()
  const second = render(page())
  expect(within(history()).getAllByRole('button').map(b => b.textContent)).toEqual(['GÀ', 'cơm', 'tôm', 'cá', 'bún', 'Xóa lịch sử'])
  await user.click(screen.getByText('Xóa lịch sử'))
  second.unmount()
  render(page())
  expect(history()).toBeNull()
})

it('isolates guest and account history after a session change', async () => {
  const user = userEvent.setup()
  const view = render(page('a'))
  await submit(user, 'mì')
  view.rerender(page('b'))
  expect(history()).toBeNull()
  view.rerender(page())
  expect(history()).toBeNull()
  view.rerender(page('a'))
  expect(within(history()).getByText('mì')).toBeInTheDocument()
})

it('keeps the clear button available when removing history fails', async () => {
  const user = userEvent.setup()
  render(page())
  await submit(user, 'cơm')
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => { throw new Error('blocked') })
  await user.click(screen.getByText('Xóa lịch sử'))
  expect(screen.getByText('Không thể xóa lịch sử đã lưu trong trình duyệt.')).toBeInTheDocument()
  expect(within(history()).getByText('cơm')).toBeInTheDocument()
  await user.click(screen.getByText('Xóa lịch sử'))
  expect(history()).toBeNull()
})

it('reuses a term with the current allergy selection and never persists group IDs', async () => {
  const user = userEvent.setup()
  const filteredPage = id => (
    <AllergyFilterContext.Provider value={{
      ...defaultAllergyFilter, provided: true, mode: 'guest', groupIds: [id], filterKey: 'guest:' + id,
    }}>
      {page()}
    </AllergyFilterContext.Provider>
  )
  const view = render(filteredPage(7))
  await submit(user, 'phở')
  await submit(user, 'cơm')
  view.rerender(filteredPage(9))
  await user.click(within(history()).getByText('phở'))
  await user.click(box())
  await user.keyboard('{Enter}')
  await screen.findByText('Không tìm thấy món phù hợp')
  expect(dishes.search).toHaveBeenLastCalledWith(expect.objectContaining({
    search: 'phở', flavor: 'CAY', allergyGroupIds: [9],
  }))
  expect(JSON.parse(localStorage.getItem('dish-search:v1:guest'))).toEqual(['phở', 'cơm'])
  await user.click(screen.getByText('Xóa lịch sử'))
  expect(localStorage.getItem('dish-search:v1:guest')).toBeNull()
})

it('allows searching with damaged or unavailable storage', async () => {
  localStorage.setItem('dish-search:v1:guest', '{')
  const user = userEvent.setup()
  render(page())
  expect(history()).toBeNull()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage disabled') })
  await submit(user, 'phở')
  expect(screen.getByText('Trình duyệt không lưu được lịch sử tìm kiếm.')).toBeInTheDocument()
  expect(dishes.search).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'phở' }))
})
