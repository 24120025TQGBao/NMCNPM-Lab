import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BaseMap } from '../../components/map/BaseMap'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { restaurants } from '../../lib/api'

const initial = { name: '', address: '', opening_hours: '', description: '', lat: '', lng: '' }

export default function CreateRestaurantPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [duplicate, setDuplicate] = useState(null)
  // Chỉ cho xác nhận trùng với đúng dữ liệu đã gửi, kể cả khi API trả về muộn.
  const warning = duplicate?.form === form ? duplicate : null
  const candidates = warning?.candidates ?? []
  const [busy, setBusy] = useState(false)
  const set = (key, value) => setForm((previous) => ({ ...previous, [key]: value }))
  const point = {
    lat: form.lat === '' ? 10.7769 : Number(form.lat),
    lng: form.lng === '' ? 106.7009 : Number(form.lng),
  }

  async function submit(event, confirmed = false) {
    event?.preventDefault()
    const lat = Number(form.lat)
    const lng = Number(form.lng)
    if (!form.name.trim() || !form.address.trim() || form.lat === '' || form.lng === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Vui lòng nhập tên, địa chỉ và tọa độ hợp lệ.')
      return
    }
    setBusy(true)
    setError('')
    setDuplicate(null)
    try {
      const result = await restaurants.create({
        name: form.name.trim(), address: form.address.trim(), location: { lat, lng },
        opening_hours: form.opening_hours.trim() || null,
        description: form.description.trim() || null,
        confirm_not_duplicate: confirmed,
      })
      navigate(`/me/restaurants/${result.id}/menu`)
    } catch (caught) {
      if (caught.code === 'RESTAURANT_DUPLICATE_SUSPECTED') {
        setDuplicate({
          form, candidates: caught.candidates,
          message: 'Có thể quán này đã có trên hệ thống. Kiểm tra trước khi tiếp tục.',
        })
      } else if (caught.code === 'RESTAURANT_ALREADY_EXISTS') {
        setDuplicate({ form, message: 'Quán cùng tên và vị trí đã tồn tại.' })
      } else {
        setError(caught.message || 'Không thể thêm quán. Vui lòng thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  return <div className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-semibold">Thêm quán ăn</h1>
    <Button to="/me/restaurants" variant="secondary">Quán của tôi</Button>
    {(error || warning) && <Alert tone="error">{error || warning.message}</Alert>}
    {candidates.length > 0 && <div className="space-y-2"><p>Quán có thể bị trùng:</p>
      {candidates.map((item) => <Button key={item.id} variant="secondary" to={`/restaurants/${item.id}`}>{item.name} · {item.address}</Button>)}
      <Button disabled={busy} onClick={() => submit(null, true)}>Vẫn thêm mới</Button>
    </div>}
    <form className="space-y-4" onSubmit={submit}>
      <label className="block">Tên quán <input required minLength={2} maxLength={150} className="w-full rounded-control border border-border p-3" value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
      <label className="block">Địa chỉ <input required minLength={5} maxLength={300} className="w-full rounded-control border border-border p-3" value={form.address} onChange={(e) => set('address', e.target.value)} /></label>
      <label className="block">Giờ mở cửa <input maxLength={100} className="w-full rounded-control border border-border p-3" value={form.opening_hours} onChange={(e) => set('opening_hours', e.target.value)} /></label>
      <label className="block">Mô tả <textarea maxLength={1000} className="w-full rounded-control border border-border p-3" value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
      <p>Chọn vị trí trên bản đồ hoặc nhập tọa độ.</p>
      <BaseMap center={point} zoom={15} markers={form.lat && form.lng ? [point] : []} onMapClick={({ lat, lng }) => setForm((previous) => ({ ...previous, lat: String(lat), lng: String(lng) }))} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Vĩ độ <input required type="number" step="any" min="-90" max="90" className="w-full rounded-control border border-border p-3" value={form.lat} onChange={(e) => set('lat', e.target.value)} /></label>
        <label>Kinh độ <input required type="number" step="any" min="-180" max="180" className="w-full rounded-control border border-border p-3" value={form.lng} onChange={(e) => set('lng', e.target.value)} /></label>
      </div>
      <Button disabled={busy} type="submit">{busy ? 'Đang lưu…' : 'Thêm quán'}</Button>
    </form>
  </div>
}
