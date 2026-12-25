import { useEffect, useId, useState } from 'react'
import { TextField } from '../../components/ui/TextField'
import { Button } from '../../components/ui/Button'
import { restaurantsRead } from '../../lib/api'

const pageSize = 20

export function ReviewRestaurantPicker({ value, onChange }) {
  const selectId = useId()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const q = query.trim()
  const current = result?.q === q && result.page === page && result.attempt === attempt ? result : null

  useEffect(() => {
    if (q.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const { data, meta } = await restaurantsRead.list({ q, page, limit: pageSize, signal: controller.signal })
        if (!controller.signal.aborted) setResult({ q, page, attempt, rows: data, total: meta.total })
      } catch {
        if (!controller.signal.aborted) setResult({ q, page, attempt, failed: true })
      }
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [q, page, attempt])

  const rows = current?.rows ?? []
  const options = value && !rows.some((row) => row.id === value.id) ? [value, ...rows] : rows
  let status = 'Nhập ít nhất 2 ký tự để tìm quán.'
  if (q.length >= 2) {
    if (!current) status = 'Đang tìm quán…'
    else if (current.failed) status = 'Không tìm được quán. Vui lòng thử lại.'
    else status = rows.length ? `Trang ${page}` : 'Không có quán nào phù hợp.'
  }

  return <div className="space-y-2">
    <TextField label="Tìm quán theo tên" type="search" value={query} onChange={(event) => {
      if (event.target.value.trim() !== q) { setResult(null); setPage(1) }
      setQuery(event.target.value)
    }} />
    <label className="block" htmlFor={selectId}>Chọn quán</label>
    <select id={selectId} value={value?.id ?? ''} className="w-full rounded-control border border-border p-3"
      onChange={(event) => onChange(options.find((row) => String(row.id) === event.target.value) ?? null)}>
      <option value="">Chưa chọn</option>
      {options.map((row) => <option key={row.id} value={row.id}>{row.name}{row.address ? ` · ${row.address}` : ''}</option>)}
    </select>
    <p role="status" className="text-sm">{status}</p>
    {current?.failed && <Button type="button" variant="secondary" onClick={() => setAttempt(attempt + 1)}>Thử tìm lại</Button>}
    {current && !current.failed && <div className="flex flex-wrap gap-2">
      {page > 1 && <Button type="button" variant="secondary" onClick={() => setPage(page - 1)}>Quán ở trang trước</Button>}
      {page * pageSize < current.total && <Button type="button" variant="secondary" onClick={() => setPage(page + 1)}>Quán ở trang sau</Button>}
    </div>}
  </div>
}
