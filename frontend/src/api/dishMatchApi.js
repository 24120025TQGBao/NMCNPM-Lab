import { get } from '../lib/api/client'
import { mapMatchDishList } from './adapters'
import { fetchMockDishMatch } from '../mocks/dishMatch.mock'

// Mock chỉ bật ở DEV (và VITE_USE_MOCK_API khác 'false'). Bản production luôn gọi API thật.
const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_API !== 'false'

export async function matchDishes({ ingredients, pantry = true, signal } = {}) {
  const ingStr = Array.isArray(ingredients) ? ingredients.join(',') : ingredients

  if (USE_MOCK) {
    const raw = await fetchMockDishMatch({ ingredients: ingStr, pantry })
    return mapMatchDishList(raw)
  }

  const raw = await get('/dishes/match', {
    query: { ingredients: ingStr, pantry: String(pantry) },
    signal,
  })
  return mapMatchDishList(raw)
}
