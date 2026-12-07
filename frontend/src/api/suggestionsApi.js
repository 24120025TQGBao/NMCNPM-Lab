import { get } from '../lib/api/client'
import { mapSuggestionList } from './adapters'
import { fetchMockSuggestions } from '../mocks/suggestions.mock'

// Mock chỉ bật ở DEV (và VITE_USE_MOCK_API khác 'false'). Bản production luôn gọi API thật.
const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_API !== 'false'

// FE14: khách gửi allergyGroupIds (CSV allergy_group_ids); thành viên gửi authenticated=true (chỉ Bearer,
// backend lọc theo hồ sơ) và KHÔNG gửi lựa chọn tạm của khách.
export async function getSuggestions({ exclude, the, random, limit = 1, vung_mien, allergyGroupIds, authenticated = false, signal } = {}) {
  if (USE_MOCK) {
    const raw = await fetchMockSuggestions({ exclude, the, random, limit, vung_mien })
    return mapSuggestionList(raw)
  }

  const query = {
    exclude: Array.isArray(exclude) ? exclude.join(',') : exclude,
    the: Array.isArray(the) ? the.join(',') : the,
    random: random ? 'true' : undefined,
    limit,
    vung_mien,
    allergy_group_ids: !authenticated && allergyGroupIds?.length ? allergyGroupIds.join(',') : undefined,
  }

  const raw = await get('/suggestions', { query, auth: authenticated, signal })
  return mapSuggestionList(raw)
}
