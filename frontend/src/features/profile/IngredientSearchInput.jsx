import { useEffect, useId, useRef, useState } from 'react'
import { ingredients } from '../../lib/api'
import { vi } from '../../i18n/vi'

const DEBOUNCE_MS = 250
const t = vi.profile.allergies

// Ô tìm nguyên liệu cho trang hồ sơ, gọi services/ingredients (GET /api/ingredients thật ở production).
// Cố ý không dùng api/ingredientsApi.js: adapter đó có mock bật mặc định nên có thể trả ID giả, mà ID ở đây được lưu vào hồ sơ dị ứng.
// Chỉ nguyên liệu chọn từ danh sách gợi ý mới được thêm.
export function IngredientSearchInput({ id, placeholder, disabled, error, onSelect }) {
  const listId = useId()
  const rootRef = useRef(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState({ items: [], searched: false, failed: false })
  const [loading, setLoading] = useState(false)
  const [closed, setClosed] = useState(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const items = await ingredients.search(trimmed, { limit: 8, signal: controller.signal })
        if (controller.signal.aborted) return
        setResults({ items, searched: true, failed: false })
      } catch (err) {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setResults({ items: [], searched: true, failed: true })
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    const onPointer = (event) => { if (!rootRef.current?.contains(event.target)) setClosed(true) }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [])

  const hasQuery = query.trim() !== ''
  const open = hasQuery && !closed && (loading || results.searched)

  function change(value) {
    setQuery(value)
    setActive(-1)
    setClosed(false)
    if (value.trim()) setLoading(true)
    else {
      setLoading(false)
      setResults({ items: [], searched: false, failed: false })
    }
  }

  function choose(item) {
    onSelect(item)
    setQuery('')
    setClosed(false)
    setActive(-1)
    setLoading(false)
    setResults({ items: [], searched: false, failed: false })
  }

  function onKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (open && active >= 0 && active < results.items.length) choose(results.items[active])
    } else if (event.key === 'ArrowDown' && open) {
      event.preventDefault()
      setActive((i) => Math.min(i + 1, results.items.length - 1))
    } else if (event.key === 'ArrowUp' && open) {
      event.preventDefault()
      setActive((i) => Math.max(i - 1, -1))
    } else if (event.key === 'Escape') {
      setClosed(true)
      setActive(-1)
    }
  }

  const optionId = (index) => `${listId}-option-${index}`
  return (
    <div ref={rootRef} className="relative w-full">
      <input
        id={id}
        role="combobox"
        type="text"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        value={query}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setClosed(false)}
        className="min-h-14 w-full rounded-control border border-border bg-white px-4 text-base"
      />
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger-fg">{error}</p>}
      {open && (
        <ul id={listId} role="listbox" aria-label={t.suggestionsLabel} className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-control border border-border bg-white py-1 shadow-card">
          {results.items.map((item, index) => (
            <li key={item.id} id={optionId(index)} role="option" aria-selected={index === active}
              onClick={() => choose(item)} onMouseEnter={() => setActive(index)}
              className={`cursor-pointer px-4 py-2.5 ${index === active ? 'bg-lemon-gold/20 font-medium' : 'hover:bg-surface'}`}>
              {item.name}
            </li>
          ))}
          {loading && !results.items.length && <li className="px-4 py-3 text-center text-ink-muted">{t.searching}</li>}
          {!loading && results.failed && <li className="px-4 py-3 text-center text-danger-fg">{t.searchFailed}</li>}
          {!loading && !results.failed && results.searched && !results.items.length && <li className="px-4 py-3 text-center text-ink-muted">{t.noMatch}</li>}
        </ul>
      )}
    </div>
  )
}
