import { useState } from 'react'

const LIMIT = 5

function uniqueRecent(values) {
  if (!Array.isArray(values)) return []
  const terms = new Map()
  for (const value of values) {
    if (typeof value !== 'string') continue
    const text = value.trim().normalize('NFC')
    if (!text || text.length > 100) continue
    const key = text.toLocaleLowerCase('vi')
    if (!terms.has(key)) terms.set(key, text)
    if (terms.size === LIMIT) break
  }
  return [...terms.values()]
}

function load(key) {
  try {
    return key ? uniqueRecent(JSON.parse(localStorage.getItem(key))) : []
  } catch {
    return []
  }
}

// SearchFilters remounts when the account changes. Only keep submitted dish names.
export function useSearchHistory(scope) {
  const key = scope && 'dish-search:v1:' + scope
  const [terms, setTerms] = useState(() => load(key))
  const [notice, setNotice] = useState('')

  function save(next) {
    if (!key) return
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
      setTerms(next)
      setNotice('')
    } catch {
      setNotice(next.length ? 'Trình duyệt không lưu được lịch sử tìm kiếm.' : 'Không thể xóa lịch sử đã lưu trong trình duyệt.')
    }
  }

  function remember(text) {
    if (text) save(uniqueRecent([text, ...terms]))
  }

  return { terms, notice, remember, clear: () => save([]) }
}
