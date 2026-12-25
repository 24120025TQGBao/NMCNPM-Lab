import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { reviews } from '../../lib/api'
import { DishPicker } from '../posts/DishPicker'
import { ReviewRestaurantPicker } from './ReviewRestaurantPicker'

export default function CreateReviewPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const restaurantId = Number(params.get('restaurant_id'))
  const [restaurant, setRestaurant] = useState(() =>
    Number.isSafeInteger(restaurantId) && restaurantId > 0
      ? { id: restaurantId, name: params.get('restaurant_name') || `Quán #${restaurantId}` }
      : null)
  const [form, setForm] = useState({ title: '', content: '', rating: '5', price: '' })
  const [dish, setDish] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key, value) => setForm((previous) => ({ ...previous, [key]: value }))
  const submit = async (event) => {
    event.preventDefault()
    if (!restaurant) { setError('Bạn cần chọn quán trước khi gửi đánh giá.'); return }
    setBusy(true)
    setError('')
    try {
      const data = await reviews.create({
        restaurant_id: restaurant.id, title: form.title.trim(), content: form.content.trim(),
        rating: Number(form.rating), dish_id: dish?.id ?? null,
        price_paid: form.price === '' ? null : Number(form.price),
      })
      navigate(`/posts/${data.id}`)
    } catch (cause) {
      setError(cause.message || 'Không gửi được đánh giá. Vui lòng thử lại.')
    } finally { setBusy(false) }
  }
  return <div className="mx-auto max-w-2xl space-y-4">
    <h1 className="text-3xl font-semibold">Viết đánh giá quán</h1>
    {error && <Alert tone="error">{error}</Alert>}
    <form onSubmit={submit} className="space-y-3">
      <ReviewRestaurantPicker value={restaurant} onChange={setRestaurant} />
      <label className="block">Tiêu đề <input required minLength={3} maxLength={150} value={form.title} onChange={(event) => set('title', event.target.value)} className="w-full rounded-control border border-border p-3" /></label>
      <label className="block">Nhận xét <textarea required maxLength={2000} value={form.content} onChange={(event) => set('content', event.target.value)} className="w-full rounded-control border border-border p-3" /></label>
      <label className="block">Số sao <select value={form.rating} onChange={(event) => set('rating', event.target.value)} className="w-full rounded-control border border-border p-3">{[1, 2, 3, 4, 5].map((star) => <option key={star} value={star}>{star} sao</option>)}</select></label>
      <div><p className="mb-2">Món đã dùng (nếu có)</p><DishPicker value={dish} onChange={setDish} /></div>
      <label className="block">Giá đã trả (₫, nếu có) <input type="number" min="0" max="9999999999.99" step="0.01" value={form.price} onChange={(event) => set('price', event.target.value)} className="w-full rounded-control border border-border p-3" /></label>
      <Button type="submit" disabled={busy}>{busy ? 'Đang gửi…' : 'Đăng đánh giá'}</Button>
    </form>
  </div>
}
