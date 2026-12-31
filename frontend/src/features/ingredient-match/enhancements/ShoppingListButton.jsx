import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { buildShoppingList, copyShoppingList } from './shoppingList'

export default function ShoppingListButton({ dishes, clipboard = globalThis.navigator?.clipboard }) {
  const text = buildShoppingList(dishes)
  const [feedback, setFeedback] = useState(null)
  const [copying, setCopying] = useState(false)
  const [purchased, setPurchased] = useState([])
  const names = text ? text.split('\n').map((line) => line.replace(/^- /, '')) : []
  async function copy() {
    setCopying(true)
    setFeedback(null)
    try {
      await copyShoppingList(text, clipboard)
      setFeedback({ text, success: true, message: 'Đã sao chép danh sách đi chợ.' })
    } catch (error) {
      setFeedback({ text, success: false, message: error.message || 'Không sao chép được danh sách. Vui lòng thử lại.' })
    } finally {
      setCopying(false)
    }
  }
  return (
    <div className="space-y-2">
      {names.length > 0 && <ul aria-label="Nguyên liệu cần mua" className="space-y-2">
        {names.map((name) => <li key={name}><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={purchased.includes(name)} onChange={() => setPurchased((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name])} /><span className={purchased.includes(name) ? 'text-ink-muted line-through' : ''}>{name}</span></label></li>)}
      </ul>}
      <Button variant="secondary" disabled={!text || copying} onClick={copy}>
        {copying ? 'Đang sao chép…' : 'Sao chép danh sách đi chợ'}
      </Button>
      {feedback?.text === text && (
        <p role={feedback.success ? 'status' : 'alert'} className="text-sm">
          {feedback.message}
        </p>
      )}
    </div>
  )
}
