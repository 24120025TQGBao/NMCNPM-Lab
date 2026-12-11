import { useState } from 'react'
import MatchResultGroup from './MatchResultGroup'

const tabs = [
  ['READY', 'Nấu ngay'],
  ['MISSING_1_2', 'Thiếu 1–2 thứ'],
  ['NEED_SHOPPING', 'Cần đi chợ'],
  ['INCOMPLETE', 'Chưa đủ dữ liệu để kết luận'],
]

export default function MatchResults({ groups, unlockSectionSlot, renderDishActions }) {
  const [selected, setSelected] = useState(null)
  const availableTabs = tabs.filter(([id]) => groups?.some((group) => group.id === id && group.items?.length))
  const active = availableTabs.some(([id]) => id === selected) ? selected : availableTabs[0]?.[0] || 'READY'
  const activeGroup = groups?.find((group) => group.id === active)
  return (
    <div className="space-y-8">
      {unlockSectionSlot && <div id="fe11-unlock-slot" className="w-full">{unlockSectionSlot}</div>}
      {!availableTabs.length ? (
        <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-muted">Chưa có món nào khớp với các nguyên liệu này. Thử thêm nguyên liệu khác.</p>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="Nhóm kết quả đối sánh" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {availableTabs.map(([id, label]) => {
              const count = groups.find((group) => group.id === id)?.items.length || 0
              return <button key={id} type="button" role="tab" aria-selected={active === id} aria-controls={`match-panel-${id}`} onClick={() => setSelected(id)} className={`min-h-16 rounded-card border p-3 text-left text-sm font-semibold ${active === id ? 'border-jungle-green bg-jungle-green text-white' : 'border-border bg-white text-ink hover:border-jungle-green'}`}>{label} <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-xs">{count}</span></button>
            })}
          </div>
          <div role="tabpanel" id={`match-panel-${active}`} className="min-h-32">
            {activeGroup ? <MatchResultGroup key={activeGroup.id} group={activeGroup} renderDishActions={renderDishActions} /> : <p className="rounded-card border border-border bg-white p-6 text-ink-muted">Chưa có món trong nhóm này.</p>}
          </div>
        </>
      )}
    </div>
  )
}
