// Run alongside CreateRestaurantPage.test.jsx in a disposable FE20 checkout.
import { expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderRoutes } from '../../test/renderWithAuth'
import CreateRestaurantPage from './CreateRestaurantPage'
import { restaurants } from '../../lib/api'

vi.mock('../../components/map/BaseMap', () => ({
  BaseMap: ({ markers }) => <output data-testid="marker">{JSON.stringify(markers[0])}</output>,
}))
vi.mock('../../lib/api', () => ({ restaurants: { create: vi.fn() } }))

it.each([[10.78, 106.69], [0, 106.69], [10.78, 0]])('marker matches submission at %s, %s', async (lat, lng) => {
  restaurants.create.mockReset().mockRejectedValue(new Error('QA'))
  renderRoutes([{ path: '/restaurants/new', element: <CreateRestaurantPage /> }], {
    initialEntry: '/restaurants/new',
  })
  for (const [label, value] of [['Tên quán', 'Quán thử'], ['Địa chỉ', '12 Đường A'],
    ['Vĩ độ', String(lat)], ['Kinh độ', String(lng)]]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  const marker = JSON.parse(screen.getByTestId('marker').textContent)
  fireEvent.click(screen.getByRole('button', { name: 'Thêm quán' }))
  await waitFor(() => expect(restaurants.create).toHaveBeenCalledTimes(1))
  const sent = restaurants.create.mock.calls[0][0].location
  expect(sent).toEqual({ lat, lng })
  expect(marker).toEqual(sent)
})
