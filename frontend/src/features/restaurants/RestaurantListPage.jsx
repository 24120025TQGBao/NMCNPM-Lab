import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BaseMap } from '../../components/map/BaseMap'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { restaurantsRead } from '../../lib/api'
import { useAuth } from '../auth/useAuth'
import { useCatalogResource } from '../dishes/useCatalogResource'

const money = (amount) => `${Number(amount).toLocaleString('vi-VN')} ₫`

export default function RestaurantListPage() {
  const { status } = useAuth()
  const [params, setParams] = useSearchParams()
  const [locationError, setLocationError] = useState('')
  const [locating, setLocating] = useState(false)
  const latestParams = useRef(params)
  const locationRequest = useRef(0)
  useLayoutEffect(() => { latestParams.current = params }, [params])
  useLayoutEffect(() => () => { locationRequest.current++ }, [])

  const dishId = params.get('dish_id') || undefined
  const page = Number(params.get('page')) || 1
  const lat = params.get('lat')?.trim()
  const lng = params.get('lng')?.trim()
  const hasCoordinates = Boolean(lat && lng)
  const queryLat = hasCoordinates ? lat : undefined
  const queryLng = hasCoordinates ? lng : undefined
  const radiusM = hasCoordinates ? params.get('radius_m') || undefined : undefined
  const priceMin = params.get('price_min') || undefined
  const priceMax = params.get('price_max') || undefined

  const load = useCallback((signal) => restaurantsRead.list({
    dishId, page, lat: queryLat, lng: queryLng, radiusM, priceMin, priceMax, signal,
  }), [dishId, page, queryLat, queryLng, radiusM, priceMin, priceMax])
  const { data: result, error, loading, retry } = useCatalogResource(load)

  function updateParams(values) {
    const next = new URLSearchParams(latestParams.current)
    for (const [key, value] of Object.entries(values)) {
      if (value === '') next.delete(key)
      else next.set(key, value)
    }
    if (('lat' in values || 'lng' in values) && !next.has('lat') && !next.has('lng')) {
      next.delete('radius_m')
    }
    if (!('page' in values)) next.delete('page')
    // Đồng bộ URL ngay để lần nhập tiếp theo không đọc lại bộ lọc cũ.
    if (next.toString() !== latestParams.current.toString()) setParams(next, { flushSync: true })
  }

  function setFilter(key, value) {
    if (key === 'lat' || key === 'lng') {
      locationRequest.current++
      setLocating(false)
      setLocationError('')
    }
    updateParams({ [key]: value })
  }

  const locate = () => {
    if (!navigator.geolocation) { setLocationError('Thiết bị không hỗ trợ vị trí. Vui lòng nhập tọa độ.'); return }
    setLocationError('')
    const request = ++locationRequest.current
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== locationRequest.current) return
      updateParams({ lat: String(coords.latitude), lng: String(coords.longitude) })
      setLocating(false)
    }, () => {
      if (request !== locationRequest.current) return
      setLocationError('Không lấy được vị trí. Bạn có thể nhập tọa độ bên dưới.')
      setLocating(false)
    })
  }
  const rows = result?.data ?? []
  const markers = rows.filter((item) => Number.isFinite(Number(item.location?.lat)) && Number.isFinite(Number(item.location?.lng)))
    .map((item) => ({ lat: Number(item.location.lat), lng: Number(item.location.lng) }))
  const center = markers[0] || { lat: 10.7769, lng: 106.7009 }
  const returnTo = `/restaurants?${params.toString()}`

  return <div className="mx-auto max-w-4xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-semibold">Quán ăn{dishId ? ` bán món #${dishId}` : ''}</h1>
      <div className="flex flex-wrap gap-2">
        {status === 'member' && <Button to="/me/restaurants" variant="secondary">Quán của tôi</Button>}
        <Button to="/restaurants/new">Thêm quán</Button>
      </div>
    </div>
    <div className="space-y-3 rounded-card border border-border p-4" aria-label="Bộ lọc quán ăn">
      <Button variant="secondary" onClick={locate} disabled={locating}>{locating ? 'Đang lấy vị trí…' : 'Dùng vị trí hiện tại'}</Button>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Vĩ độ <input aria-label="Vĩ độ" type="number" min="-90" max="90" step="any" value={params.get('lat') || ''} onChange={(event) => setFilter('lat', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Kinh độ <input aria-label="Kinh độ" type="number" min="-180" max="180" step="any" value={params.get('lng') || ''} onChange={(event) => setFilter('lng', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <div>
          <label>Bán kính (m) <input disabled={!hasCoordinates} aria-describedby={hasCoordinates ? undefined : 'radius-help'} type="number" min="1" value={params.get('radius_m') || ''} onChange={(event) => setFilter('radius_m', event.target.value)} className="w-full rounded-control border border-border p-2 disabled:opacity-60" /></label>
          {!hasCoordinates && <p id="radius-help" className="text-sm">Cần đủ vĩ độ và kinh độ để lọc theo bán kính.</p>}
        </div>
        <label>Giá từ (₫) <input type="number" min="0" step="0.01" value={params.get('price_min') || ''} onChange={(event) => setFilter('price_min', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
        <label>Giá đến (₫) <input type="number" min="0" step="0.01" value={params.get('price_max') || ''} onChange={(event) => setFilter('price_max', event.target.value)} className="w-full rounded-control border border-border p-2" /></label>
      </div>
    </div>
    {locationError && <Alert tone="error">{locationError}</Alert>}
    {error && <Alert tone="error">{error.message || 'Không tải được danh sách quán.'}</Alert>}
    {loading ? <Spinner label="Đang tải quán ăn…" /> : error ? <Button onClick={retry}>Thử lại</Button> : <>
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
        {page > 1 && <Button variant="secondary" onClick={() => updateParams({ page: String(page - 1) })}>Trang trước</Button>}
        {page * 20 < (result?.meta?.total || 0) && <Button variant="secondary" onClick={() => updateParams({ page: String(page + 1) })}>Trang sau</Button>}
      </div>
    </>}
  </div>
}
