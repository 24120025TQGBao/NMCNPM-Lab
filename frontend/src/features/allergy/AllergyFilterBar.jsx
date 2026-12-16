import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { allergyGroups } from '../../lib/api'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { vi } from '../../i18n/vi'
import { useAllergyFilter } from './useAllergyFilter'

const t = vi.allergyFilter

function chipClass(pressed) {
  return `inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
    pressed ? 'border-jungle-green bg-jungle-green text-white' : 'border-border bg-white text-ink hover:bg-surface'
  }`
}

// Thanh chọn nhóm dị ứng dùng chung cho hai tab của /goi-y. Thành viên không chọn ở đây: backend dùng hồ sơ.
export function AllergyFilterBar() {
  const { provided, ready, mode, authenticated, groupIds, setGroupIds } = useAllergyFilter()
  const showGroups = provided && !authenticated
  const [groups, setGroups] = useState({ status: 'loading', items: [] }) // loading | ready | error
  const [reload, setReload] = useState(0)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!showGroups) return undefined
    const controller = new AbortController()
    allergyGroups.list({ signal: controller.signal })
      .then((items) => setGroups({ status: 'ready', items }))
      .catch(() => { if (!controller.signal.aborted) setGroups({ status: 'error', items: [] }) })
    return () => controller.abort()
  }, [showGroups, reload])

  if (!provided) return null
  if (authenticated) {
    return (
      <p role="status" className="mb-4 flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3 text-sm">
        <span className="font-medium text-jungle-green">{t.profileActive}</span>
        <Link to="/me/profile" className="underline">{t.profileLink}</Link>
      </p>
    )
  }

  const known = new Set(groups.items.map((g) => g.id))
  const orphanIds = groupIds.filter((id) => !known.has(id)) // đã chọn nhưng danh sách chưa tải được
  const toggle = (id) => setGroupIds(groupIds.includes(id) ? groupIds.filter((x) => x !== id) : [...groupIds, id])
  const retry = () => { setGroups({ status: 'loading', items: [] }); setReload((n) => n + 1) }

  return (
    <section aria-labelledby="allergy-bar-title" className="mb-4 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="allergy-bar-title" className="text-sm font-semibold">{t.barTitle}</h2>
        {mode === 'guest' && (
          <button type="button" className="text-xs font-medium text-jungle-green underline" onClick={() => setGroupIds([])}>
            {t.clear}
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-muted">{t.barHint}</p>
      <button type="button" aria-expanded={expanded} aria-controls="allergy-group-options" onClick={() => setExpanded((value) => !value)}
        className="mt-3 min-h-11 w-full rounded-control border border-border bg-white px-4 text-left font-medium text-jungle-green">
        {expanded ? 'Thu gọn nhóm dị ứng' : `Chọn nhóm dị ứng${groupIds.length ? ` · Đã chọn ${groupIds.length}` : ''}`}
      </button>
      {groups.status === 'loading' && <Spinner label={t.groupsLoading} />}
      {groups.status === 'error' && (
        <div className="mt-2 space-y-2">
          <Alert tone="warning">{t.groupsFailed}</Alert>
          <Button variant="secondary" onClick={retry}>{t.retry}</Button>
        </div>
      )}
      <div id="allergy-group-options" role="group" aria-labelledby="allergy-bar-title" className={expanded ? 'mt-3 flex flex-wrap gap-2' : 'hidden'}>
        {groups.items.map((group) => (
          <button key={group.id} type="button" className={chipClass(groupIds.includes(group.id))} aria-pressed={groupIds.includes(group.id)}
            disabled={!ready} onClick={() => toggle(group.id)}>
            {group.name}
          </button>
        ))}
        {orphanIds.map((id) => (
          <button key={`unknown-${id}`} type="button" className={chipClass(true)} aria-pressed disabled={!ready} onClick={() => toggle(id)}>
            {t.unknownGroup(id)}
          </button>
        ))}
      </div>
    </section>
  )
}
