import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import MatchResults from './MatchResults'
import { groupMatchResults } from '../groupMatchResults'

const dish = (id, name, extra = {}) => ({ id, name, matchRatio: 0.8, haveCount: 1, totalCount: 2, missing: [], readiness: 'READY', isIncomplete: false, ...extra })
const view = (dishes) => <MemoryRouter><MatchResults groups={groupMatchResults(dishes)} /></MemoryRouter>

describe('QA08 ingredient result regression against Sprint 2 acceptance', () => {
  it('S2-02.10 hides every empty result group, including its tab', () => {
    render(view([dish(1, 'Món thiếu', { readiness: 'MISSING_1_2' }), dish(2, 'Món chưa rõ', { isIncomplete: true })]))
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    expect(screen.queryByRole('tab', { name: /Nấu ngay/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Cần đi chợ/ })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Thiếu 1–2 thứ/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('S2-02.10 keeps an incomplete 100% match out of the ready group', async () => {
    const user = userEvent.setup()
    render(view([dish(1, 'Món đủ'), dish(2, 'Món thiếu dữ liệu', { isIncomplete: true, matchRatio: 1, haveCount: 2 })]))
    expect(screen.queryByRole('link', { name: /Món thiếu dữ liệu/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Chưa đủ dữ liệu để kết luận/ }))
    expect(screen.getByRole('link', { name: /Món thiếu dữ liệu/ })).toBeInTheDocument()
    expect(screen.getByText('Chưa đủ dữ liệu thành phần để kết luận')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Món đủ/ })).not.toBeInTheDocument()
  })

  it('S2-02.11 and S2-02.12 preserve API ordering and weighted ratio separately from counts', () => {
    render(view([dish(70, 'Món API đứng trước'), dish(4, 'Món API đứng sau', { matchRatio: 0.9 })]))
    const panel = within(screen.getByRole('tabpanel'))
    expect(panel.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/dishes/70', '/dishes/4'])
    expect(panel.getByRole('progressbar', { name: 'Mức khớp 80%' })).toHaveAttribute('aria-valuenow', '80')
    expect(panel.getAllByText('Có 1/2 nguyên liệu')).toHaveLength(2)
  })

  it('returns to an available group when a new search removes the selected group', async () => {
    const user = userEvent.setup()
    const { rerender } = render(view([dish(1, 'Món cũ'), dish(2, 'Món thiếu cũ', { readiness: 'MISSING_1_2' })]))
    await user.click(screen.getByRole('tab', { name: /Thiếu 1–2 thứ/ }))
    rerender(view([dish(3, 'Món kết quả mới')]))
    expect(screen.getByRole('tab', { name: /Nấu ngay/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: /Món kết quả mới/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Món thiếu cũ/ })).not.toBeInTheDocument()
  })

  it('S2-02.13 presents an empty response as guidance without result tabs', () => {
    render(view([]))
    expect(screen.getByText(/Chưa có món nào khớp/)).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
