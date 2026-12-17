// @vitest-environment jsdom
/**
 * v2.2222: primaries only reach their own Account-Man jobs (v2.2177 RLS), and
 * Recent Reports also lists reports on jobs that list them as superintendent and
 * the reports they wrote on any job — so the section must not offer them the
 * job-detail door (clickable job name + "Job detail" chip). Other roles keep both.
 *
 * 2026-11-19: a primary reads their own jobs' reports alone. The database decides
 * (migration 20261119040000_primary_scope_reports, held by the primary-scope-reports
 * SQL bed); the card lists what `list_reports_with_job_info` answers, counts from that
 * list alone, and says over it whose reports those are.
 */
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'

const report = {
  id: 'r1',
  template_name: 'Status Report',
  created_by_user_id: 'u1',
  created_by_name: 'Abraham',
  // Inside the card's 14-day window, whenever the suite runs.
  created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  field_values: { 'How complete is the job?': '100' },
  job_ledger_id: 'j1',
  project_id: null,
  job_display_name: 'Mike Holmby',
  job_hcp_number: '473',
  job_address: null,
}
/** What list_reports_with_job_info answers; the empty-state case empties it. */
const listed: { rows: unknown[] } = { rows: [report] }
const reads: {
  reports?: () => Promise<unknown>
  marks?: () => Promise<unknown>
  write?: (opened: boolean, ids: string[]) => Promise<unknown>
  refresh?: () => void
} = {}

vi.mock('../../hooks/useRealtimeChannel', () => ({
  useRealtimeChannel: (enabled: boolean, name: string, _filters: unknown, refresh: () => void) => {
    if (name === 'dashboard-reports-changes') reads.refresh = enabled ? refresh : undefined
  },
}))
/** True for a test that runs on a device held in the hand, where a report is marked opened with a swipe. */
const device = { handHeld: false }

vi.mock('../../lib/paintedMap/handHeld', () => ({ handHeld: () => device.handHeld }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as unknown as { rpc: (name: string) => unknown; from: (name: string) => Record<string, unknown> }
  const origRpc = stub.rpc.bind(stub)
  stub.rpc = (name: string) =>
    name === 'list_reports_with_job_info' ? reads.reports?.() ?? Promise.resolve({ data: listed.rows, error: null }) : origRpc(name)
  const origFrom = stub.from.bind(stub)
  stub.from = (name) => {
    const query = origFrom(name)
    if (name === 'report_reads') {
      if (reads.marks) query.gte = reads.marks
      if (reads.write) {
        query.upsert = (rows: { report_id: string }[]) => reads.write!(true, rows.map((row) => row.report_id))
        query.in = (_field: string, ids: string[]) => reads.write!(false, ids)
      }
    }
    return query
  }
  return { supabase: stub }
})

let offPageViewer: { user: { id: string } | null; role: UserRole | null; archivedCaller: boolean } | undefined
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  const mock = useAuthModuleMock()
  return { ...mock, useAuth: () => ({ ...mock.useAuth(), ...offPageViewer }) }
})

import { AppToastProvider } from '../../contexts/AppToastProvider'
import { useToastContext } from '../../contexts/ToastContext'
import { DashboardRecentReportsSection } from './DashboardRecentReportsSection'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { UserRole } from '../../hooks/useAuth'

async function renderExpandedAs(role: UserRole) {
  renderWithProviders(<DashboardRecentReportsSection authUserId="me" role={role} />)
  await waitFor(() => expect(screen.getByText('Recent Reports')).toBeTruthy())
  fireEvent.click(screen.getByText('Recent Reports'))
  await waitFor(() => expect(screen.getByText(/Mike Holmby/)).toBeTruthy())
  fireEvent.click(screen.getByText(/Abraham/))
  await waitFor(() => expect(screen.getByText(/How complete is the job/)).toBeTruthy())
}

describe('DashboardRecentReportsSection — primary job-detail gating', () => {
  it('primary: job name is plain text and there is no Job detail chip', async () => {
    await renderExpandedAs('primary')
    expect(screen.queryByRole('button', { name: /Job details/ })).toBeNull()
    expect(screen.queryByText('Job detail')).toBeNull()
  })
})

describe('DashboardRecentReportsSection — no report yet (punch list #184, sweep C)', () => {
  it('the empty list links to Jobs → Reports, where New report is', async () => {
    listed.rows = []
    try {
      renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="assistant" />)
      await waitFor(() => expect(screen.getByText('Recent Reports')).toBeTruthy())
      fireEvent.click(screen.getByText('Recent Reports'))
      const empty = await waitFor(() => {
        const el = document.querySelector('[data-empty-state]') as HTMLElement | null
        expect(el).not.toBeNull()
        return el as HTMLElement
      })
      expect(empty.textContent).toBe('No reports yet. Reports is where you write one.')
      expect(screen.getByRole('link', { name: 'Reports' }).getAttribute('href')).toBe('/jobs?tab=reports')
    } finally {
      listed.rows = [report]
    }
  })
})

describe('DashboardRecentReportsSection — a primary reads their own jobs\' reports (2026-11-19)', () => {
  const second = { ...report, id: 'r2', job_ledger_id: 'j2', job_display_name: 'Lloyd Field Bathroom Rough', created_by_name: 'Abraham' }

  it('the counts are the list the database answered, and no more', async () => {
    listed.rows = [report, second]
    const counts: Array<{ inWindow: number; fresh: number } | null> = []
    try {
      renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="primary" onCounts={(c) => counts.push(c)} />)
      await waitFor(() => expect(counts[counts.length - 1]).toEqual({ inWindow: 2, fresh: 2 }))
      fireEvent.click(screen.getByText('Recent Reports'))
      await waitFor(() => expect(screen.getByText(/Lloyd Field Bathroom Rough/)).toBeTruthy())
      expect(screen.getByLabelText('2 new reports')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Mark 2 opened' })).toBeTruthy()
      expect(document.querySelectorAll('li').length).toBe(2)
    } finally {
      listed.rows = [report]
    }
  })

  it('the card says whose reports a primary reads, and says nothing to the office', async () => {
    renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="primary" />)
    await waitFor(() => expect(screen.getByText('Recent Reports')).toBeTruthy())
    fireEvent.click(screen.getByText('Recent Reports'))
    await waitFor(() => expect(screen.getByText(/Mike Holmby/)).toBeTruthy())
    expect(document.querySelector('[data-reports-scope]')?.textContent).toBe('You see reports on jobs where you are the account manager or the superintendent, and reports you wrote.')
  })

  it('the office reads the list with no line', async () => {
    renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="assistant" />)
    await waitFor(() => expect(screen.getByText(/Mike Holmby/)).toBeTruthy())
    expect(document.querySelector('[data-reports-scope]')).toBeNull()
  })

  it('a primary with no report on their jobs reads whose reports the list waits for', async () => {
    listed.rows = []
    try {
      renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="primary" />)
      await waitFor(() => expect(screen.getByText('Recent Reports')).toBeTruthy())
      fireEvent.click(screen.getByText('Recent Reports'))
      const empty = await waitFor(() => {
        const el = document.querySelector('[data-empty-state]') as HTMLElement | null
        expect(el).not.toBeNull()
        return el as HTMLElement
      })
      expect(empty.textContent).toBe('No reports on your jobs yet. Reports is where you write one.')
    } finally {
      listed.rows = [report]
    }
  })
})

describe('DashboardRecentReportsSection — one heading row, a foot, and Opened (punch list #426)', () => {
  /** `n` reports an hour apart, the newest first, each on its own made-up job. */
  const filed = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...report, id: `n${i}`, job_ledger_id: `j${i}`, job_display_name: `Maple Court Lot ${i + 1}`, created_at: new Date(Date.now() - (i + 1) * 60 * 60 * 1000).toISOString() }))
  const open = async (rows: unknown[], role: UserRole = 'assistant') => {
    listed.rows = rows
    renderWithProviders(<DashboardRecentReportsSection authUserId="me" role={role} />)
    await waitFor(() => expect(screen.getByText('Maple Court Lot 1')).toBeTruthy())
  }
  const restore = () => {
    listed.rows = [report]
  }

  it('the heading holds the fold, the title and the badge, and nothing else', async () => {
    try {
      await open(filed(2))
      const head = document.querySelector('[data-dashboard-card-head]') as HTMLElement
      expect(head.querySelectorAll('button').length).toBe(1)
      expect(head.querySelector('a')).toBeNull()
      expect(head.textContent).toContain('2 new')
      // What acted on the whole list, and the two doors, are at the foot.
      expect(document.querySelector('[data-reports-foot="mark"]')?.textContent).toBe('2 new reportsMark 2 opened')
      const doors = document.querySelector('[data-reports-foot="doors"]') as HTMLElement
      expect(doors.textContent).toBe('Email reportsView all ›')
      expect(screen.getByRole('link', { name: 'View all ›' }).getAttribute('href')).toBe('/jobs?tab=reports')
    } finally {
      restore()
    }
  })

  it('a ninth new report is counted, and comes up when one of the eight is marked opened', async () => {
    try {
      await open(filed(9))
      expect(screen.getByLabelText('9 new reports')).toBeTruthy()
      expect(document.querySelectorAll('[data-reports-list] > li').length).toBe(8)
      expect(screen.queryByText('Maple Court Lot 9')).toBeNull()
      expect(screen.getByRole('button', { name: 'Mark 8 opened' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Mark opened, Maple Court Lot 1' }))
      await waitFor(() => expect(screen.getByText('Maple Court Lot 9')).toBeTruthy())
      expect(screen.getByLabelText('8 new reports')).toBeTruthy()
      expect(screen.queryByText('Maple Court Lot 1')).toBeNull()
      expect(screen.getByRole('button', { name: 'Opened, 1 report' })).toBeTruthy()
    } finally {
      restore()
    }
  })

  it('Mark opened says what it did with Undo, and Undo puts the report back as new', async () => {
    try {
      await open(filed(2))
      fireEvent.click(screen.getByRole('button', { name: 'Mark opened, Maple Court Lot 2' }))
      expect(await screen.findByText('Marked opened: Maple Court Lot 2.')).toBeTruthy()
      expect(screen.getByLabelText('1 new report')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      await waitFor(() => expect(screen.getByLabelText('2 new reports')).toBeTruthy())
      expect(screen.queryByRole('button', { name: /^Opened,/ })).toBeNull()
    } finally {
      restore()
    }
  })

  it('with every report marked opened the list says nothing is new, and Mark unread brings one back', async () => {
    try {
      await open(filed(2))
      fireEvent.click(screen.getByRole('button', { name: 'Mark 2 opened' }))
      const empty = await waitFor(() => {
        const el = document.querySelector('[data-empty-state]') as HTMLElement | null
        expect(el).not.toBeNull()
        return el as HTMLElement
      })
      expect(empty.textContent).toBe('Nothing new to read. A report lands here when the crew files one.')
      expect(document.querySelector('[data-reports-foot="mark"]')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Opened, 2 reports' }))
      fireEvent.click(screen.getByRole('button', { name: 'Mark unread, Maple Court Lot 1' }))
      await waitFor(() => expect(screen.getByLabelText('1 new report')).toBeTruthy())
      expect(document.querySelectorAll('[data-reports-list] > li').length).toBe(1)
    } finally {
      restore()
    }
  })

  it('a press on the name opens the report in place, where Job detail is, and there is no Done', async () => {
    try {
      await open(filed(1))
      expect(screen.queryByRole('button', { name: /Job details/ })).toBeNull()
      fireEvent.click(screen.getByText('Maple Court Lot 1'))
      await waitFor(() => expect(screen.getByText(/How complete is the job/)).toBeTruthy())
      expect(screen.getByRole('button', { name: 'Job detail' })).toBeTruthy()
      expect(screen.queryByText(/Done/)).toBeNull()
      // Opened in place: it stays in the list with its tick, and no longer counts as new.
      expect(screen.getByLabelText('Opened')).toBeTruthy()
      expect(screen.queryByLabelText(/new report/)).toBeNull()
      expect(document.querySelector('[data-reports-foot="mark"]')?.textContent).toBe('Every report here is opened.')
    } finally {
      restore()
    }
  })

  it('a report older than 14 days is not on the card, which then says nothing is new', async () => {
    listed.rows = [{ ...report, id: 'old', created_at: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString() }]
    try {
      renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="assistant" />)
      await waitFor(() => expect(screen.getByText('Recent Reports')).toBeTruthy())
      fireEvent.click(screen.getByText('Recent Reports'))
      await waitFor(() => expect(document.querySelector('[data-empty-state]')?.textContent).toBe('Nothing new to read. A report lands here when the crew files one.'))
      expect(screen.queryByText(/Mike Holmby/)).toBeNull()
    } finally {
      restore()
    }
  })

  it('on a device held in the hand, a swipe to the left marks a report opened and the foot says how', async () => {
    device.handHeld = true
    const pointer = (el: Element, type: string, x: number) => fireEvent(el, new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: 10, button: 0 }))
    try {
      await open(filed(2))
      expect(document.querySelector('[data-reports-foot="mark"]')?.textContent).toBe('Swipe a report left to mark it opened.Mark 2 opened')
      // No word press on the row: the strip's press carries its name for Tab and a screen reader.
      expect(document.querySelectorAll('[data-swipe-away-press]').length).toBe(0)
      const slide = document.querySelector('[data-report-row="n0"] [data-swipe-away-slide]') as HTMLElement
      pointer(slide, 'pointerdown', 300)
      pointer(slide, 'pointermove', 280)
      pointer(slide, 'pointermove', 150)
      pointer(slide, 'pointerup', 150)
      expect(await screen.findByText('Marked opened: Maple Court Lot 1.')).toBeTruthy()
      expect(screen.getByLabelText('1 new report')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Opened, 1 report' })).toBeTruthy()
      // The swipe did not also open the report.
      expect(screen.queryByText(/How complete is the job/)).toBeNull()
    } finally {
      device.handHeld = false
      restore()
    }
  })

  it('on a device held in the hand, the list\'s first report alone carries the sign, and Opened\'s first the way back (v2.8604)', async () => {
    device.handHeld = true
    const pointer = (el: Element, type: string, x: number) => fireEvent(el, new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: 10, button: 0 }))
    try {
      localStorage.removeItem('pipetooling.swipeSign.me')
      await open(filed(3))
      const signed = [...document.querySelectorAll('[data-swipe-away-sign]')]
      expect(signed.length).toBe(1)
      expect(signed[0]!.closest('[data-report-row]')?.getAttribute('data-report-row')).toBe('n0')
      const slide = document.querySelector('[data-report-row="n0"] [data-swipe-away-slide]') as HTMLElement
      pointer(slide, 'pointerdown', 300)
      pointer(slide, 'pointermove', 280)
      pointer(slide, 'pointermove', 150)
      pointer(slide, 'pointerup', 150)
      expect(await screen.findByText('Marked opened: Maple Court Lot 1.')).toBeTruthy()
      // The person swiped a report themselves: the sign is done, the way out.
      expect(JSON.parse(localStorage.getItem('pipetooling.swipeSign.me') ?? 'null')?.away?.learned).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Opened, 1 report' }))
      expect(document.querySelector('[data-reports-opened] [data-report-row="n0"] [data-swipe-away-sign]')).not.toBeNull()
      expect(document.querySelectorAll('[data-reports-list] [data-swipe-away-sign]').length).toBe(1)
    } finally {
      device.handHeld = false
      localStorage.removeItem('pipetooling.swipeSign.me')
      restore()
    }
  })

  it('at a desk, Mark unread from Opened says what it did, and Undo marks the report opened again (v2.8603)', async () => {
    try {
      await open(filed(2))
      fireEvent.click(screen.getByRole('button', { name: 'Mark 2 opened' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Opened, 2 reports' }))
      expect(screen.getByText('You marked these opened. Mark unread puts one back.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Mark unread, Maple Court Lot 1' }))
      expect(await screen.findByText('Marked unread: Maple Court Lot 1.')).toBeTruthy()
      await waitFor(() => expect(screen.getByLabelText('1 new report')).toBeTruthy())
      // The toast of Mark 2 opened is about both reports and still stands. The newest Undo is this report's.
      const undos = screen.getAllByRole('button', { name: 'Undo' })
      fireEvent.click(undos[undos.length - 1]!)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Opened, 2 reports' })).toBeTruthy())
      expect(screen.queryByLabelText('1 new report')).toBeNull()
    } finally {
      restore()
    }
  })

  it('on a device held in the hand, an opened report has no press: a swipe to the right marks it unread (v2.8603)', async () => {
    device.handHeld = true
    const pointer = (el: Element, type: string, x: number) => fireEvent(el, new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: 10, button: 0 }))
    try {
      await open(filed(2))
      fireEvent.click(screen.getByRole('button', { name: 'Mark 2 opened' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Opened, 2 reports' }))
      expect(screen.getByText('You marked these opened. Swipe one right to mark it unread.')).toBeTruthy()
      expect(document.querySelectorAll('[data-swipe-away-press]').length).toBe(0)
      const slide = document.querySelector('[data-reports-opened] [data-report-row="n0"] [data-swipe-away-slide]') as HTMLElement
      expect(slide.closest('[data-swipe-away-row]')?.getAttribute('data-swipe-away-row')).toBe('right')
      pointer(slide, 'pointerdown', 100)
      pointer(slide, 'pointermove', 120)
      pointer(slide, 'pointermove', 250)
      pointer(slide, 'pointerup', 250)
      expect(await screen.findByText('Marked unread: Maple Court Lot 1.')).toBeTruthy()
      await waitFor(() => expect(screen.getByLabelText('1 new report')).toBeTruthy())
      expect(screen.getByRole('button', { name: 'Opened, 1 report' })).toBeTruthy()
      // The swipe did not also open the report.
      expect(screen.queryByText(/How complete is the job/)).toBeNull()
    } finally {
      device.handHeld = false
      restore()
    }
  })
})

describe('Recent Reports only counts a confirmed list and opened marks (#426)', () => {
  const mount = () => {
    const counts: Array<{ inWindow: number; fresh: number } | null> = []
    renderWithProviders(<DashboardRecentReportsSection authUserId="me" role="assistant" onCounts={(c) => counts.push(c)} />)
    return counts
  }

  it('waits for the opened marks without flashing zero or counting every report as new', async () => {
    let finish!: (reply: unknown) => void
    const pending = new Promise((resolve) => { finish = resolve })
    reads.marks = () => pending
    try {
      const counts = mount()
      fireEvent.click(screen.getByText('Recent Reports'))
      await screen.findByText('Loading recent reports…')
      expect(counts).toEqual([null])
      expect(document.querySelector('[data-empty-state], [data-report-row]')).toBeNull()
      finish({ data: [{ report_id: report.id }], count: 1, error: null })
      await screen.findByRole('button', { name: 'Opened, 1 report' })
      expect(counts).toEqual([null, { inWindow: 1, fresh: 0 }])
      expect(screen.queryByLabelText(/new report/)).toBeNull()
    } finally {
      reads.marks = undefined
    }
  })

  for (const initiallyOpened of [false, true]) {
    it(`keeps Undo of a swipe to ${initiallyOpened ? 'unread' : 'opened'} when realtime marks arrive before the list`, async () => {
      device.handHeld = true
      const writes: boolean[] = []
      let opened = initiallyOpened
      reads.write = async (next) => {
        writes.push(next)
        opened = next
        return { data: null, error: null }
      }
      reads.marks = async () => ({
        data: opened ? [{ report_id: report.id }] : [], count: opened ? 1 : 0, error: null,
      })
      try {
        const counts = mount()
        if (initiallyOpened) {
          fireEvent.click(screen.getByText('Recent Reports'))
          fireEvent.click(await screen.findByRole('button', { name: 'Opened, 1 report' }))
        } else {
          await screen.findByLabelText('1 new report')
        }
        const slide = document.querySelector('[data-report-row="r1"] [data-swipe-away-slide]') as HTMLElement
        const positions = initiallyOpened ? [100, 120, 250, 250] : [300, 280, 150, 150]
        ;['pointerdown', 'pointermove', 'pointermove', 'pointerup'].forEach((type, i) => {
          fireEvent(slide, new window.MouseEvent(type, { bubbles: true, clientX: positions[i], clientY: 10, button: 0 }))
        })
        const undo = await screen.findByRole('button', { name: 'Undo' })
        let finish!: (reply: unknown) => void
        const pending = new Promise((resolve) => { finish = resolve })
        reads.reports = () => pending
        await act(async () => { reads.refresh!() })
        expect(counts[counts.length - 1]).toBeNull()
        await act(async () => { fireEvent.click(undo) })
        await act(async () => { finish({ data: [report], error: null }) })
        expect(counts[counts.length - 1]).toEqual({ inWindow: 1, fresh: initiallyOpened ? 0 : 1 })
        expect(screen.queryByText('Loading recent reports…')).toBeNull()
        expect(writes).toEqual([!initiallyOpened, initiallyOpened])
      } finally {
        device.handHeld = false
        reads.reports = reads.marks = reads.write = undefined
      }
    })
  }

  // Hold the first request while the UI moves on. The component runs its real
  // retry helper, and a fresh read below uses only the simulated saved rows.
  function delayedMarks(initial: string[], failure?: 'retry' | 'first' | 'undo') {
    const saved = new Set(initial)
    const calls: string[] = []
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    let readCount = 0
    reads.marks = async () => {
      readCount++
      return { data: [...saved].map((report_id) => ({ report_id })), count: saved.size, error: null }
    }
    reads.write = async (opened, ids) => {
      const attempt = calls.push((opened ? '+' : '-') + ids.join(','))
      if (attempt === 1) {
        await pending
        if (failure === 'retry') return { data: null, error: { code: '40001', message: 'Transient conflict' } }
      }
      if ((failure === 'first' && attempt === 1) || (failure === 'undo' && attempt === 2)) {
        return { data: null, error: { code: '42501', message: 'Refused' } }
      }
      for (const id of ids) {
        if (opened) saved.add(id)
        else saved.delete(id)
      }
      return { data: null, error: null }
    }
    const counts: Array<number | undefined> = []
    const card = (role: UserRole = 'assistant', viewer = 'me') => (
      <DashboardRecentReportsSection authUserId={viewer} role={role} onCounts={(c) => counts.push(c?.fresh)} />
    )
    const { rerender } = renderWithProviders(card())
    const count = () => counts[counts.length - 1]
    const refresh = async () => {
      await act(async () => { reads.refresh!() })
      expect(screen.queryByText('Loading recent reports…')).toBeNull()
    }
    return {
      calls, saved, count, refresh, readCount: () => readCount,
      leave: () => rerender(<div>Another page</div>),
      show: (role?: UserRole, viewer?: string) => rerender(card(role, viewer)),
      finish: async () => { await act(async () => { release() }) },
      restore: () => {
        release()
        reads.marks = reads.write = undefined
        listed.rows = [report]
      },
    }
  }

  const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
  for (const opened of [false, true]) {
    for (const failure of [undefined, 'retry', 'first', 'undo'] as const) {
      const scenario = failure === 'first' ? 'a refused save' : failure === 'undo' ? 'a refused Undo'
        : failure === 'retry' ? 'an automatic retry' : 'a delayed save'
      it(`orders Undo after marking ${opened ? 'unread' : 'opened'} with ${scenario}`, async () => {
        const state = delayedMarks(opened ? [report.id] : [], failure)
        try {
          if (opened) {
            fireEvent.click(screen.getByText('Recent Reports'))
            await press('Opened, 1 report')
          }
          await press(`Mark ${opened ? 'unread' : 'opened'}, ${report.job_display_name}`)
          // Let the transient error start its backoff before Undo.
          if (failure === 'retry') await state.finish()
          await press('Undo')
          const expected = opened ? 0 : 1
          expect(state.count()).toBe(expected)
          await state.refresh()
          expect(state.count()).toBe(expected)
          if (failure !== 'retry') await state.finish()
          const first = opened ? '-r1' : '+r1'
          const undo = opened ? '+r1' : '-r1'
          const attempts = failure === 'retry' ? [first, first, undo] : [first, undo]
          await waitFor(() => expect(state.calls).toEqual(attempts), { timeout: 2500 })
          if (failure === 'first' || failure === 'undo') {
            await waitFor(() => expect(state.readCount()).toBe(3))
          }
          await state.refresh()
          const fresh = failure === 'undo' ? 1 - expected : expected
          expect(state.count()).toBe(fresh)
          expect(state.saved.has(report.id)).toBe(fresh === 0)
          expect(state.calls).toEqual(attempts)
        } finally {
          state.restore()
        }
      })
    }
  }

  for (const transition of ['role', 'route'] as const) {
    for (const opened of [false, true]) {
      it(`applies Undo to the current count after a ${transition} change from ${opened ? 'opened' : 'new'}`, async () => {
        const state = delayedMarks(opened ? [report.id] : [])
        try {
          if (opened) {
            fireEvent.click(screen.getByText('Recent Reports'))
            await press('Opened, 1 report')
          }
          await press(`Mark ${opened ? 'unread' : 'opened'}, ${report.job_display_name}`)
          await state.finish()
          if (transition === 'route') state.leave()
          state.show(transition === 'route' ? 'assistant' : 'controller')
          await waitFor(() => expect(state.count()).toBe(opened ? 1 : 0))
          await press('Undo')
          expect(state.count()).toBe(opened ? 0 : 1)
          expect(!!screen.queryByLabelText('1 new report')).toBe(!opened)
          expect(state.saved.has(report.id)).toBe(opened)
          await state.refresh()
          expect(state.count()).toBe(opened ? 0 : 1)
        } finally {
          state.restore()
        }
      })
    }
  }

  for (const failure of [undefined, 'undo'] as const) {
    it(`returns during an off-page Undo and reconciles its ${failure ? 'failure' : 'success'}`, async () => {
      const state = delayedMarks([], failure)
      try {
        await press(`Mark opened, ${report.job_display_name}`)
        state.leave()
        await press('Undo')
        state.show()
        await screen.findByLabelText('1 new report')
        expect(state.calls).toEqual(['+r1'])
        await state.finish()
        expect(state.calls).toEqual(['+r1', '-r1'])
        expect(state.count()).toBe(failure ? 0 : 1)
        expect(state.saved.has(report.id)).toBe(!!failure)
        expect(state.readCount()).toBe(failure ? 3 : 2)
      } finally {
        state.restore()
      }
    })
  }

  it('queues a returning card’s Undo behind an open save from the previous role', async () => {
    const state = delayedMarks([])
    try {
      await press(`Mark opened, ${report.job_display_name}`)
      state.show('controller')
      await waitFor(() => expect(state.count()).toBe(0))
      await press('Undo')
      expect(state.count()).toBe(1)
      expect(state.calls).toEqual(['+r1'])
      await state.finish()
      expect(state.calls).toEqual(['+r1', '-r1'])
      await state.refresh()
      expect(state.count()).toBe(1)
    } finally {
      state.restore()
    }
  })

  it.each(['different viewer', 'hidden role'])('ignores a stale Undo after a %s', async (transition) => {
    const state = delayedMarks([])
    try {
      await press(`Mark opened, ${report.job_display_name}`)
      await state.finish()
      if (transition === 'hidden role') {
        state.show('helpers')
        expect(screen.queryByText('Recent Reports')).toBeNull()
      } else state.show('assistant', 'someone-else')
      await press('Undo')
      expect(state.calls).toEqual(['+r1'])
      state.show()
      await waitFor(() => expect(state.count()).toBe(0))
    } finally {
      state.restore()
    }
  })

  const other = { ...report, id: 'r2', job_display_name: 'Second report' }
  it('saves the independent part of an overlapping batch without waiting for the earlier deletion', async () => {
    listed.rows = [report, other]
    const state = delayedMarks([report.id])
    try {
      await press('Opened, 1 report')
      await press(`Mark unread, ${report.job_display_name}`)
      await press('Mark 2 opened')
      expect(state.calls).toEqual(['-r1', '+r2'])
      expect(state.saved.has(other.id)).toBe(true)
      await state.finish()
      await state.refresh()
      expect(state.calls).toEqual(['-r1', '+r2', '+r1'])
      expect(state.count()).toBe(0)
    } finally {
      state.restore()
    }
  })

  it('keeps the original batch together and follows up only on the report marked unread', async () => {
    listed.rows = [report, other]
    const state = delayedMarks([])
    try {
      await press('Mark 2 opened')
      await press('Opened, 2 reports')
      await press(`Mark unread, ${report.job_display_name}`)
      expect(state.count()).toBe(1)
      await state.finish()
      await state.refresh()
      expect(state.calls).toEqual(['+r1,r2', '-r1'])
      expect([...state.saved]).toEqual([other.id])
      expect(state.count()).toBe(1)
    } finally {
      state.restore()
    }
  })

  it('coalesces a second reversal while saving and lets an unrelated report finish', async () => {
    listed.rows = [report, other]
    const state = delayedMarks([])
    try {
      await press(`Mark opened, ${report.job_display_name}`)
      await press('Undo')
      await press(`Mark opened, ${report.job_display_name}`)
      await press(`Mark opened, ${other.job_display_name}`)
      expect(state.calls).toEqual(['+r1', '+r2'])
      expect([...state.saved]).toEqual([other.id])
      await state.finish()
      await state.refresh()
      expect(state.count()).toBe(0)
      expect(state.calls).toEqual(['+r1', '+r2'])
    } finally {
      state.restore()
    }
  })

  const partial = async () => ({ data: [], error: { message: 'Read failed' } })
  const rejected = async () => { throw new Error('Connection lost') }
  for (const [source, reason, fail] of [
    ['reports', 'response error', partial],
    ['reports', 'rejection', rejected],
    ['reports', 'missing data', async () => ({ data: null, error: null })],
    ['marks', 'response error', partial],
    ['marks', 'rejection', rejected],
    ['marks', 'incomplete response', async () => ({ data: [], count: 1, error: null })],
  ] as const) {
    it(`offers Retry after ${source} ${reason} and restores the right count`, async () => {
      reads[source] = fail
      try {
        const counts = mount()
        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain(source === 'reports' ? 'Could not load recent reports.' : 'Could not check which reports you’ve opened.')
        expect(counts).toEqual([null])
        expect(document.querySelector('[data-empty-state], [data-report-row], [data-reports-foot="mark"]')).toBeNull()
        expect(screen.queryByLabelText(/new report/)).toBeNull()
        reads[source] = undefined
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await screen.findByLabelText('1 new report')
        expect(counts).toEqual([null, { inWindow: 1, fresh: 1 }])
        expect(screen.queryByRole('alert')).toBeNull()
      } finally {
        reads[source] = undefined
      }
    })
  }
})

describe('Recent Reports notices persist only for their viewer while away from the Dashboard', () => {
  function AnotherPage() {
    const { showActionToast } = useToastContext()
    return <button onClick={() => showActionToast('Other notice', { label: 'Other action', onClick: () => {} })}>Other page</button>
  }

  const here = { user: { id: 'me' }, role: 'assistant' as const, archivedCaller: false }
  const host = (dashboard: boolean) => (
    <AppToastProvider>
      {dashboard ? <DashboardRecentReportsSection authUserId="me" role="assistant" /> : <AnotherPage />}
    </AppToastProvider>
  )

  it.each([
    ['changed account', { ...here, user: { id: 'other' } }],
    ['signed out', { ...here, user: null, role: null }],
    ['hidden role', { ...here, role: 'helpers' as const }],
    ['Away page', { ...here, archivedCaller: true }],
  ] as const)('dismisses Undo after %s and ignores a failure even after returning', async (_, next) => {
    let finish!: (reply: unknown) => void
    const pending = new Promise((resolve) => { finish = resolve })
    reads.write = () => pending
    offPageViewer = here
    try {
      const { rerender } = renderWithProviders(host(true))
      fireEvent.click(await screen.findByRole('button', { name: 'Mark opened, Mike Holmby' }))
      rerender(host(false))
      fireEvent.click(screen.getByText('Other page'))
      expect(screen.getByText('Marked opened: Mike Holmby.')).toBeTruthy()
      offPageViewer = next
      rerender(host(false))
      expect(screen.queryByText(/Mike Holmby/)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
      offPageViewer = here
      rerender(host(false))
      await act(async () => { finish({ data: null, error: { code: '23505', message: 'Rejected fixture' } }) })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Other action' })).toBeTruthy()
    } finally {
      offPageViewer = undefined
      reads.write = undefined
    }
  })

  it('keeps an eligible role change actionable, then hides its save error on sign-out', async () => {
    offPageViewer = here
    const calls: boolean[] = []
    reads.write = async (opened) => {
      calls.push(opened)
      return { data: null, error: opened ? null : { code: '23505', message: 'Rejected fixture' } }
    }
    try {
      const { rerender } = renderWithProviders(host(true))
      fireEvent.click(await screen.findByRole('button', { name: 'Mark opened, Mike Holmby' }))
      offPageViewer = { ...here, role: 'controller' }
      rerender(host(false))
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      await screen.findByRole('alert')
      expect(calls).toEqual([true, false])
      offPageViewer = { ...here, user: null, role: null }
      rerender(host(false))
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      offPageViewer = undefined
      reads.write = undefined
    }
  })
})
