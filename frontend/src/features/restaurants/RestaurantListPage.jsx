import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BaseMap } from '../../components/map/BaseMap'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { restaurantsRead } from '../../lib/api'

const money = (amount) => `${Number(amount).toLocaleString('vi-VN')} ₫`

export default function RestaurantListPage() {
  const [params, setParams] = useSearchParams()
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [locating, setLocating] = useState(false)
  const [reload, setReload] = useState(0)
  const dishId = params.get('dish_id') || ''
  const page = Number(params.get('page')) || 1
  const setFilter = (key, value) => { setLoading(true); setParams((previous) => {
    const next = new URLSearchParams(previous)
    if (value === '') next.delete(key)
    else next.set(key, value)
    next.delete('page')
    return next
  }) }

  useEffect(() => {
    const controller = new AbortController()
    restaurantsRead.list({
      dishId: dishId || undefined, lat: params.get('lat') || undefined,
      lng: params.get('lng') || undefined, radiusM: params.get('radius_m') || undefined,
      priceMin: params.get('price_min') || undefined, priceMax: params.get('price_max') || undefined,
      page, signal: controller.signal,
    }).then((data) => { if (!controller.signal.aborted) { setResult(data); setError(''); setLoading(false) } })
      .catch((cause) => { if (!controller.signal.aborted) { setError(cause.message || 'Không tải được danh sách quán.'); setLoading(false) } })
    return () => controller.abort()
  }, [params, dishId, page, reload])

  const locate = () => {
    if (!navigator.geolocation) { setError('Thiết bị không hỗ trợ vị trí. Vui lòng nhập tọa độ.'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLoading(true)
      setParams((previous) => { const next = new URLSearchParams(previous); next.set('lat', String(coords.latitude)); next.set('lng', String(coords.longitude)); next.delete('page'); return next })
      setLocating(false)
    }, () => { setError('Không lấy được vị trí. Bạn có thể nhập tọa độ bên dưới.'); setLocating(false) })
  }
  const rows = result?.data ?? []
  const markers = rows.filter((item) => Number.isFinite(Number(item.location?.lat)) && Number.isFinite(Number(item.location?.lng)))
    .map((item) => ({ lat: Number(item.location.lat), lng: Number(item.location.lng) }))
  const center = markers[0] || { lat: 10.7769, lng: 106.7009 }
  const returnTo = `/restaurants?${params.toString()}`

  return <div className="mx-auto max-w-4xl space-y-5">
    <h1 className="text-3xl font-semibold">Quán ăn{dishId ? ` bán món #${dishId}` : ''}</h1>
    <div className="space-y-3 rounded-card border border-border p-4" aria-label="Bộ lọc quán ăn">
      <Button variant="secondary" onClick={locate} disabled={locating}>{locating ? 'Đang lấy vị trí…' : 'Dùng vị trí hiện tại'}</Button>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Vĩ độ <input aria-label="Vĩ độ" type="number" min="-90" max="90" step="any" value={params.get('lat') || ''} onChange={(event) => setFilter('lat', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Kinh độ <input aria-label="Kinh độ" type="number" min="-180" max="180" step="any" value={params.get('lng') || ''} onChange={(event) => setFilter('lng', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Bán kính (m) <input type="number" min="1" value={params.get('radius_m') || ''} onChange={(event) => setFilter('radius_m', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Giá từ (₫) <input type="number" min="0" step="0.01" value={params.get('price_min') || ''} onChange={(event) => setFilter('price_min', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Giá đến (₫) <input type="number" min="0" step="0.01" value={params.get('price_max') || ''} onChange={(event) => setFilter('price_max', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
      </div>
    </div>
    {error && <Alert tone="error">{error}</Alert>}
    {loading ? <Spinner label="Đang tải quán ăn…" /> : error ? <Button onClick={() => { setLoading(true); setReload((value) => value + 1) }}>Thử lại</Button> : <>
      {rows.length === 0 ? <p>Chưa tìm thấy quán phù hợp.</p> : <>
        <BaseMap center={center} zoom={13} markers={markers} />
        <ul className="space-y-3">{rows.map((item) => <li key={item.id} className="rounded-card border border-border p-4">
          <h2 className="font-semibold">{item.name} {item.is_demo && <span className="text-sm">· Dữ liệu mẫu</span>}</h2>
          <p>{item.address}</p>
          {item.price != null && <p>Giá món: {money(item.price)}</p>}
          {item.distance_m != null && <p>Cách {Number(item.distance_m).toLocaleString('vi-VN')} m</p>}
          <Button variant="secondary" to={`/restaurants/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}>Xem quán</Button>
        </li>)}</ul>
      </>}
      <div className="flex gap-2">
        {page > 1 && <Button variant="secondary" onClick={() => { setLoading(true); setParams((previous) => { const next = new URLSearchParams(previous); next.set('page', String(page - 1)); return next }) }}>Trang trước</Button>}
        {page * 20 < (result?.meta?.total || 0) && <Button variant="secondary" onClick={() => { setLoading(true); setParams((previous) => { const next = new URLSearchParams(previous); next.set('page', String(page + 1)); return next }) }}>Trang sau</Button>}
      </div>
    </>}
  </div>
}
