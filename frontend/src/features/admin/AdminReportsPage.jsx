import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { admin } from '../../lib/api'
import { PAGE_SIZE } from '../../lib/config'
import { formatDateTime } from '../../lib/format'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { vi } from '../../i18n/vi'
import { useAuth } from '../auth/useAuth'
import { describeAdminError } from './adminErrors'
import { ReasonDialog } from './ReasonDialog'
import { UnlockAccountForm } from './UnlockAccountForm'

const t = vi.admin
const FILTERS = ['PENDING', 'ALL', 'RESOLVED', 'DISMISSED']
const LOADING = { status: 'loading', items: [], total: 0, error: '' }

const DIALOGS = {
  hide: { op: 'resolve', decision: 'RESOLVED', variant: 'primary', texts: t.dialog.hide },
  dismiss: { op: 'resolve', decision: 'DISMISSED', variant: 'secondary', texts: t.dialog.dismiss },
}

function ReportRow({ report, onHide, onDismiss, onLock }) {
  const pending = report.status === 'PENDING'
  const resolvedAt = formatDateTime(report.resolvedAt)
  const created = formatDateTime(report.createdAt)
  const isPost = report.targetType === 'POST'
  return (
    <li className="rounded-card border border-border bg-white p-5" aria-label={t.report.number(report.id)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{t.report.targetType[report.targetType] ?? report.targetType}</p>
        <span className="rounded-full bg-neutral-bg px-3 py-0.5 text-sm font-semibold">{t.report.status[report.status] ?? report.status}</span>
      </div>
      <p className="mt-2">
        {isPost
          ? <Link to={`/posts/${report.targetId}`} className="font-semibold text-jungle-green underline">{t.report.viewPost(report.targetId)}</Link>
          : <span>{t.report.commentCode(report.targetId)}</span>}
      </p>
      <p className="mt-2 break-words"><span className="font-semibold">{t.report.reasonLabel}: </span>{report.reason}</p>
      {created && <p className="mt-1 text-sm text-ink-muted">{t.report.createdAt}: <time dateTime={report.createdAt}>{created}</time></p>}
      {!pending && (
        <div className="mt-2 text-sm text-ink-muted">
          {resolvedAt && <p>{t.report.resolvedAt}: <time dateTime={report.resolvedAt}>{resolvedAt}</time></p>}
          {report.resolutionReason && <p className="break-words">{t.report.resolutionReason}: {report.resolutionReason}</p>}
        </div>
      )}
      {pending && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => onHide(report)}>{t.actions.hide}</Button>
          <Button variant="secondary" onClick={() => onDismiss(report)}>{t.actions.dismiss}</Button>
          <Button variant="secondary" disabled={!report.targetAuthorId} onClick={() => onLock(report)}>{t.actions.lockAuthor}</Button>
          {!report.targetAuthorId && <span className="text-sm text-ink-muted">{t.actions.lockUnsupported}</span>}
        </div>
      )}
    </li>
  )
}

export default function AdminReportsPage() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { user } = useAuth()
  const loginUrl = withRedirect('/login', pathname + search)

  const [filter, setFilter] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [state, setState] = useState(LOADING)
  const [notice, setNotice] = useState(null)
  const [dialog, setDialog] = useState(null) // { kind: 'hide' | 'dismiss' | 'lock', report, author? }

  useEffect(() => {
    const controller = new AbortController()
    admin.listReports({ status: filter === 'ALL' ? undefined : filter, page, limit: PAGE_SIZE, signal: controller.signal })
      .then((result) => {
        const lastPage = Math.max(1, Math.ceil(result.meta.total / PAGE_SIZE))
        if (!result.data.length && result.meta.total > 0 && page > lastPage) {
          setPage(lastPage) // trang hiện tại không còn: lùi về trang cuối
          return
        }
        setState({ status: 'ready', items: result.data, total: result.meta.total, error: '' })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) { navigate(loginUrl); return }
        setState({ status: err.status === 403 ? 'forbidden' : 'error', items: [], total: 0, error: err.message || vi.errors.generic })
      })
    return () => controller.abort()
  }, [filter, page, reload, navigate, loginUrl])

  const reloadList = (nextPage = page) => {
    setState(LOADING)
    setPage(nextPage)
    setReload((n) => n + 1)
  }
  const changeFilter = (next) => {
    if (next === filter) return
    setFilter(next)
    setPage(1)
    setState(LOADING)
    setNotice(null)
  }
  const goPage = (next) => { setPage(next); setState(LOADING) }

  async function confirmDecision(kind, reason) {
    const { report } = dialog
    const { decision } = DIALOGS[kind]
    try {
      await admin.resolveReport(report.id, { decision, reason })
    } catch (err) {
      const described = describeAdminError(err, 'resolve')
      if (described.kind === 'unauthorized') { navigate(loginUrl); return }
      if (described.kind === 'gone' || described.kind === 'processed') {
        setDialog(null)
        setNotice({ tone: 'warning', text: t.notice.gone })
        reloadList()
        return
      }
      throw err
    }
    setDialog(null)
    reloadList() // quyết định RESOLVED có thể xử lý nhiều báo cáo cùng đích
    setNotice({ tone: 'success', text: decision === 'RESOLVED' ? t.notice.hidden(report.id) : t.notice.dismissed(report.id) })
  }

  function startLock(report) {
    if (!report.targetAuthorId) return
    setNotice(null)
    setDialog({ kind: 'lock', report, author: { id: report.targetAuthorId } })
  }

  async function confirmLock(reason) {
    const { author } = dialog
    try {
      await admin.setUserStatus(author.id, { status: 'LOCKED', reason })
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      throw err
    }
    setDialog(null)
    setNotice({ tone: 'success', text: t.notice.locked(author.displayName) })
  }

  let list
  if (state.status === 'loading') list = <Spinner label={t.loading} />
  else if (state.status === 'forbidden') {
    list = <EmptyState title={t.forbidden.title}>{t.forbidden.body}</EmptyState>
  } else if (state.status === 'error') {
    list = (
      <div className="space-y-3">
        <Alert tone="error">{state.error}</Alert>
        <Button variant="secondary" onClick={() => reloadList()}>{t.retry}</Button>
      </div>
    )
  } else if (!state.items.length) {
    list = <EmptyState title={t.empty.title}>{t.empty.body}</EmptyState>
  } else {
    const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE))
    list = (
      <>
        <ul aria-label={t.listLabel} className="flex flex-col gap-4">
          {state.items.map((report) => (
            <ReportRow
              key={report.id}
              report={report}
              onHide={(r) => setDialog({ kind: 'hide', report: r })}
              onDismiss={(r) => setDialog({ kind: 'dismiss', report: r })}
              onLock={startLock}
            />
          ))}
        </ul>
        <nav aria-label={t.pagination.label} className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">{t.pagination.page(page, pages, state.total)}</p>
          <div className="flex gap-3">
            <Button variant="secondary" disabled={page <= 1} onClick={() => goPage(page - 1)}>{t.pagination.prev}</Button>
            <Button variant="secondary" disabled={page >= pages} onClick={() => goPage(page + 1)}>{t.pagination.next}</Button>
          </div>
        </nav>
      </>
    )
  }

  const current = dialog && dialog.kind !== 'lock' ? DIALOGS[dialog.kind] : null
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="max-w-3xl">
        <div role="group" aria-label={t.filterLabel} className="mb-6 flex flex-wrap gap-2">
          {FILTERS.map((key) => (
            <Button key={key} variant={filter === key ? 'accent' : 'secondary'} aria-pressed={filter === key} onClick={() => changeFilter(key)}>
              {key === 'ALL' ? t.filters.all : t.filters[key]}
            </Button>
          ))}
        </div>
        {notice && <Alert tone={notice.tone} className="mb-4">{notice.text}</Alert>}
        {list}
        <UnlockAccountForm onUnlocked={() => setNotice({ tone: 'success', text: t.notice.unlocked })} />
      </div>

      {current && (
        <ReasonDialog
          key={`${dialog.kind}-${dialog.report.id}`}
          title={current.texts.title}
          description={current.texts.body}
          confirmLabel={current.texts.confirm}
          confirmVariant={current.variant}
          onConfirm={(reason) => confirmDecision(dialog.kind, reason)}
          onCancel={() => setDialog(null)}
          describeError={(err) => describeAdminError(err, current.op)}
        />
      )}
      {dialog?.kind === 'lock' && (
        <ReasonDialog
          key={`lock-${dialog.report.id}`}
          title={t.dialog.lock.title}
          description={t.dialog.lock.body(dialog.author.displayName)}
          confirmLabel={t.dialog.lock.confirm}
          blockedMessage={dialog.author.id === user?.id ? t.dialog.lock.self : undefined}
          onConfirm={confirmLock}
          onCancel={() => setDialog(null)}
          describeError={(err) => describeAdminError(err, 'lock')}
        />
      )}
    </>
  )
}
