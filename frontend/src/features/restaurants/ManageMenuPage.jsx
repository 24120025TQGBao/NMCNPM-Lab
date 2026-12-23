import { useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../auth/useAuth'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { DishPicker } from '../posts/DishPicker'
import { restaurants } from '../../lib/api'

export default function ManageMenuPage() {
  const { id } = useParams()
  const { status, user } = useAuth()
  const viewerId = status === 'member' ? user?.id : null
  const load = useCallback((signal) => viewerId ? restaurants.detail(id, { signal }) : null, [id, viewerId])
  const { data, loading, error, retry } = useCatalogResource(load)
  const ownsRestaurant = Boolean(viewerId) && data?.owner?.id === viewerId

  let content
  if (loading) content = <Spinner label="Đang tải thực đơn…" />
  else if (error) content = <CatalogError message="Không tải được thực đơn quán." retry={retry} />
  else if (!ownsRestaurant) content = <Alert tone="error">Bạn không có quyền quản lý thực đơn quán này.</Alert>
  else if (data.status !== 'ACTIVE') content = <Alert tone="error">Quán đang bị ẩn nên chưa thể quản lý thực đơn.</Alert>
  else content = <MenuEditor id={id} initialMenu={data.menu ?? []} />

  return <div className="mx-auto max-w-3xl space-y-5">
    <Button to="/me/restaurants" variant="secondary">Quay lại quán của tôi</Button>
    <h1 className="text-3xl font-semibold">Quản lý thực đơn{ownsRestaurant && data.name ? ` · ${data.name}` : ''}</h1>
    {content}
  </div>
}

function MenuEditor({ id, initialMenu }) {
  const [dish, setDish] = useState(null)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [items, setItems] = useState(initialMenu)

  async function save(event) {
    event.preventDefault()
    if (!dish || price === '' || !Number.isFinite(Number(price)) || Number(price) < 0 || Number(price) >= 10000000000) {
      setActionError('Chọn món và nhập giá hợp lệ.')
      return
    }
    setBusy(true); setActionError(''); setMessage('')
    try {
      const item = await restaurants.setMenuPrice(id, dish.id, Number(price))
      setItems((previous) => [...previous.filter((old) => old.dish.id !== dish.id), item])
      setDish(null); setPrice(''); setMessage('Đã lưu giá món.')
    } catch (cause) { setActionError(cause.message || 'Không lưu được giá món.') }
    finally { setBusy(false) }
  }

  async function remove(item) {
    if (!window.confirm(`Xóa ${item.dish.name} khỏi thực đơn?`)) return
    setBusy(true); setActionError(''); setMessage('')
    try {
      await restaurants.removeMenuItem(id, item.dish.id)
      setItems((previous) => previous.filter((old) => old.dish.id !== item.dish.id))
      setMessage('Đã xóa món khỏi thực đơn.')
    } catch (cause) { setActionError(cause.message || 'Không xóa được món.') }
    finally { setBusy(false) }
  }

  return (
    <>
      {message && <Alert tone="success">{message}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}
      <ul className="space-y-2">{items.map((item) => <li key={item.dish.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-white p-3">
        <span>{item.dish.name} · {Number(item.price).toLocaleString('vi-VN')} ₫</span>
        <div className="flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => { setDish(item.dish); setPrice(String(item.price)) }}>Sửa giá</Button>
          <Button variant="secondary" disabled={busy} onClick={() => remove(item)}>Xóa món</Button></div>
      </li>)}</ul>
      {items.length === 0 && <p>Chưa có món trong thực đơn.</p>}
      <form onSubmit={save} className="space-y-3 rounded-card border border-border bg-white p-4">
        <h2 className="text-xl font-semibold">Thêm món hoặc cập nhật giá</h2>
        <DishPicker value={dish} onChange={setDish} />
        <label className="block">Giá bán (₫) <input required type="number" min="0" max="9999999999.99" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} className="w-full rounded-control border border-border p-3" /></label>
        <Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu giá'}</Button>
      </form>
    </>
  )
}
