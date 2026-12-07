// @vitest-environment jsdom
/**
 * The Lien desk's Next up list (punch list #82, PR 2): the two groups, a row's tag, words, day
 * and button, a row with no move for this viewer, the empty line, and the cards on a phone.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import LienDeskNextUp, { lienKindTagStyle, lienNextUpDueWords, lienPaperDoorStyle } from './LienDeskNextUp'
import type { LienNextUpRow } from '../../lib/jobs/lienNextUp'
import { LIEN_PHONE_PRESS_MIN_HEIGHT, LIEN_PHONE_QUIET_MIN_HEIGHT, lienPhoneRowColumns } from '../../lib/jobs/lienPhonePress'
import { LIEN_ROW_PAPER_WIDTH_PX } from '../../lib/jobs/lienRowPaperWords'
import { LIEN_ROW_PRESS_MIN_HEIGHT_PX, LIEN_ROW_PRESS_WIDTH_PX } from '../../lib/jobs/lienRowPress'
import { val } from '../../lib/valuesInPlace'

afterEach(cleanup)

const row = (over: Partial<LienNextUpRow>): LienNextUpRow => ({
  key: 'notice:j1', kind: 'notice', jobId: 'j1', gcId: 'gc1', title: '650 · AXO Schertz', sub: 'Notice to send', dueOn: '2026-10-09', daysLeft: 4, severity: 'red', group: 'now', action: 'draft', button: 'Open the notice', target: { open: 'notices', jobId: 'j1', pile: 'to_draft' }, ...over,
})

describe('LienDeskNextUp', () => {
  it('draws Needs you now and Coming up, each row with its tag, words, day and one button', () => {
    const onAct = vi.fn()
    const rows = [
      row({}),
      row({ key: 'run:gc1', jobId: null, title: 'Lowbeck Contracting', sub: '2 notices approved · to print', action: 'send_run', button: 'Print and mail 2', target: { open: 'run', gcId: 'gc1' } }),
      row({ key: 'affidavit:j2', kind: 'affidavit', jobId: 'j2', title: '977 · Stonewick', sub: 'Affidavit approved · ready to file', dueOn: '2026-11-16', daysLeft: 42, severity: 'quiet', group: 'coming', action: 'file_affidavit', button: 'File the affidavit', target: { open: 'affidavits', jobId: 'j2' } }),
    ]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} />)
    const now = screen.getByRole('region', { name: 'Needs you now' })
    expect(now.textContent).toContain('Needs you now · 2')
    expect(screen.getByRole('region', { name: 'Coming up' }).textContent).toContain('Coming up · 1')
    const first = document.querySelector('[data-lien-next-up-row="notice:j1"]') as HTMLElement
    expect(first.textContent).toContain('Monthly notice')
    expect(first.textContent).toContain('650 · AXO Schertz')
    // The day both rows share is on the head (v2.7372), so no row says it again.
    expect(now.querySelector('[data-lien-next-up-head-day]')!.textContent).toBe('due Fri Oct 9 · 4 days left')
    expect(first.textContent).not.toContain('Oct 9')
    fireEvent.click(within(first).getByRole('button', { name: 'Open the notice' }))
    expect(onAct).toHaveBeenCalledTimes(1)
    expect(onAct.mock.calls[0]![0].key).toBe('notice:j1')
    fireEvent.click(within(now).getByRole('button', { name: 'Print and mail 2' }))
    expect(onAct.mock.calls[1]![0].target).toEqual({ open: 'run', gcId: 'gc1' })
  })

  it('a chip that opens its paper is the same size and weight as a plain one (v2.7442)', () => {
    // A whole `font` set after the chip's size wiped it in the browser, so the door drew at the row's size; the test
    // browser ignores `font: inherit`, so the style itself is what is held here.
    for (const kind of ['notice', 'affidavit'] as const) {
      const door = lienPaperDoorStyle(kind, false)
      const plain = lienKindTagStyle(kind)
      expect(Object.keys(door)).not.toContain('font')
      expect([door.fontSize, door.fontWeight, door.lineHeight]).toEqual([plain.fontSize, plain.fontWeight, plain.lineHeight])
      expect(door.fontFamily).toBe('inherit')
    }
    // The drawn door wears it.
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile={false} onAct={vi.fn()} onOpenPaper={vi.fn()} gapsFor={() => 0} />)
    const drawn = screen.getByTestId('lien-next-up-paper-j1-notice')
    expect([drawn.style.fontSize, drawn.style.fontWeight]).toEqual(['0.68rem', '700'])
  })

  it('on a computer every press on the list is one size, a head’s and a row’s alike, and a second way out is words (punch list #460, step A)', () => {
    const onAct = vi.fn()
    const rows = [
      row({}),
      // A short press and a long one, a row with no act of the viewer's, and a run with a second way out.
      row({ key: 'notice:j2', jobId: 'j2', title: '702 · Ridgeway Builders', action: 'note_missed', button: 'Note it' }),
      row({ key: 'notice:j3', jobId: 'j3', title: '703 · Alder Court', action: 'letter_two', button: 'Send the attorney’s letter' }),
      row({ key: 'notice:j4', jobId: 'j4', title: '704 · Birch Street', action: 'approve', button: null, sub: 'Waiting on the leader' }),
      row({ key: 'run:printed', jobId: null, gcId: null, title: '6 notices printed', sub: 'Printed, not mailed', action: 'record_mailing', button: 'Enter mail numbers', target: { open: 'run', gcId: null }, secondary: { words: 'Take back…', target: { open: 'run', gcId: null, takeBack: true } }, jobs: [{ jobId: 'j5', title: '705 · Cedar Hollow', dueOn: '2026-10-09' }, { jobId: 'j6', title: '706 · Dogwood Lofts', dueOn: '2026-10-09' }] }),
    ]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} waitingOn="Sam" remind={{ button: 'Remind Sam of 1 paper', dead: false, onPress: () => {} }} trackPress={{ button: 'Print 2 for notarization ›', onPress: () => {} }} />)
    const presses = [...document.querySelectorAll('[data-lien-next-up-act], [data-lien-next-up-remind], [data-lien-next-up-track-press]')] as HTMLButtonElement[]
    // Five rows' presses and the heads' own: the reminder on the waiting head, the batch door on the rows on track.
    expect(presses.length).toBeGreaterThanOrEqual(6)
    expect(presses.some((b) => b.hasAttribute('data-lien-next-up-remind'))).toBe(true)
    for (const b of presses) {
      expect([b.textContent, b.style.width, b.style.minHeight, b.style.fontSize, b.style.padding, b.style.whiteSpace]).toEqual([b.textContent, `${LIEN_ROW_PRESS_WIDTH_PX}px`, `${LIEN_ROW_PRESS_MIN_HEIGHT_PX}px`, '0.8125rem', '5px 10px', 'normal'])
    }
    // Every row keeps the same column for its press, so the presses stand in one line down the page.
    for (const cell of document.querySelectorAll('[data-lien-next-up-press]')) expect((cell as HTMLElement).style.width).toBe(`${LIEN_ROW_PRESS_WIDTH_PX}px`)
    // The run's second way out is words in the link colour, with no box, and it still acts.
    const quiet = document.querySelector('[data-lien-next-up-secondary="run:printed"]') as HTMLButtonElement
    expect(quiet.textContent).toBe('Take back…')
    expect([quiet.style.padding, quiet.style.fontSize, quiet.style.color]).toEqual(['2px 0px', '0.78rem', 'var(--text-link)'])
    expect(quiet.style.background).toBe('none')
    expect(quiet.style.width).toBe('')
    fireEvent.click(quiet)
    expect(onAct.mock.calls[0]![0].target).toEqual({ open: 'run', gcId: null, takeBack: true })
  })

  it('a row with no move for this viewer still opens: the button reads Open, and a press on the row opens it too', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={[row({ action: 'approve', button: null, sub: 'Waiting on the leader' })]} loading={false} isMobile={false} onAct={onAct} />)
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy()
    fireEvent.click(document.querySelector('[data-lien-next-up-row="notice:j1"]') as HTMLElement)
    expect(onAct).toHaveBeenCalledTimes(1)
  })

  it('nothing to do reads calm and points at the Calendar; a phone row’s press fills its one column and is a fingertip tall', () => {
    const view = render(<LienDeskNextUp rows={[]} loading={false} isMobile={false} onAct={() => {}} />)
    expect((document.querySelector('[data-lien-next-up="empty"]') as HTMLElement).textContent).toContain('Nothing needs you right now.')
    view.unmount()
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile onAct={() => {}} />)
    const press = screen.getByRole('button', { name: 'Open the notice' }) as HTMLButtonElement
    // Until 2026-11-23 the press was as wide as its words and 40 px tall, on a line of its own (punch list #352, PR 3).
    expect(press.style.width).toBe('100%')
    expect(press.style.minHeight).toBe(`${LIEN_PHONE_PRESS_MIN_HEIGHT}px`)
    expect(press.style.whiteSpace).toBe('normal')
  })

  it('a phone’s row is two columns: the words at the left, one press at the right, the second way out a quiet line under the words', () => {
    const held = row({ key: 'affidavit:h', kind: 'affidavit', jobId: 'h', title: '2051 · Lakeside Remodel', sub: 'Affidavit · nobody has answered whether this home is a homestead', action: 'fix_property', button: 'Answer the homestead question', doors: [{ words: 'Not lienable…', target: { open: 'affidavits', jobId: 'h' } }] })
    const plain = row({ key: 'notice:p', jobId: 'p', title: '2041 · Ridgeway Builders' })
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={[held, plain]} loading={false} isMobile onAct={onAct} amountFor={() => 450} />)
    const heldRow = document.querySelector('[data-lien-next-up-row="affidavit:h"]') as HTMLElement
    const plainRow = document.querySelector('[data-lien-next-up-row="notice:p"]') as HTMLElement
    for (const el of [heldRow, plainRow]) {
      expect(el.getAttribute('data-layout')).toBe('columns')
      expect(el.className).toContain('lienPhoneRow')
      expect(el.style.gridTemplateColumns).toBe(lienPhoneRowColumns())
      // The press column holds one press, the row's own, and it is the same on every row.
      const direct = Array.from(el.children).filter((c) => c.tagName === 'BUTTON') as HTMLButtonElement[]
      expect(direct).toHaveLength(1)
      expect(direct[0]!.hasAttribute('data-lien-next-up-act')).toBe(true)
      expect(direct[0]!.style.width).toBe('100%')
      expect(direct[0]!.style.minHeight).toBe(`${LIEN_PHONE_PRESS_MIN_HEIGHT}px`)
    }
    // The words: the amount stands on their last line, after the paper's chip and the dots.
    const words = heldRow.querySelector('[data-lien-next-up-words]') as HTMLElement
    const meta = words.querySelector('[data-lien-next-up-meta]') as HTMLElement
    expect(meta.querySelector('[data-lien-next-up-amount]')!.textContent).toBe('$450')
    expect(within(meta).getByTestId('lien-step-mark')).toBeTruthy()
    // The second way out is under the words, never in the press column, and still acts.
    const quiet = words.querySelector('[data-lien-next-up-quiet] [data-lien-next-up-door]') as HTMLButtonElement
    expect(quiet.textContent).toBe('Not lienable…')
    expect(quiet.style.minHeight).toBe(`${LIEN_PHONE_QUIET_MIN_HEIGHT}px`)
    expect(quiet.style.color).toBe('var(--text-link)')
    fireEvent.click(quiet)
    expect(onAct).toHaveBeenCalledTimes(1)
    expect(plainRow.querySelector('[data-lien-next-up-quiet]')).toBeNull()
    // A long press takes its short form on a phone, and keeps its whole name for a reader and a hover.
    const press = heldRow.querySelector(':scope > button') as HTMLButtonElement
    expect(press.textContent).toBe('Answer it')
    expect(press.getAttribute('aria-label')).toBe('Answer the homestead question')
    expect(press.title).toBe('Answer the homestead question')
    cleanup()
    // A computer keeps the whole words and its own two buttons.
    render(<LienDeskNextUp rows={[held]} loading={false} isMobile={false} onAct={() => {}} />)
    expect(screen.getByRole('button', { name: 'Answer the homestead question' }).textContent).toBe('Answer the homestead question')
    expect(document.querySelector('[data-lien-next-up-quiet]')).toBeNull()
    expect(document.querySelector('.lienPhoneRow')).toBeNull()
  })

  it('the list is its own scroller unless the desk scrolls it with the month as one page (punch list #352, PR 0)', () => {
    const view = render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile={false} onAct={() => {}} />)
    const list = () => document.querySelector('[data-lien-next-up="list"]') as HTMLElement
    expect(list().getAttribute('data-scrolls')).toBe('yes')
    expect(list().style.overflowY).toBe('auto')
    view.unmount()
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile onAct={() => {}} scrolls={false} />)
    expect(list().getAttribute('data-scrolls')).toBe('no')
    expect(list().style.overflowY).toBe('visible')
  })

  it('a phone row wears the four dots; with no press for this viewer, the step’s name and whose it is stand beside them (punch list #352, PR 3; four named tiles from v2.4881 until then)', () => {
    render(<LienDeskNextUp rows={[row({ action: 'approve', button: 'Approve' })]} loading={false} isMobile onAct={() => {}} viewerIsLeader />)
    expect(screen.queryByTestId('lien-step-row')).toBeNull()
    expect(screen.getByTestId('lien-step-mark').getAttribute('aria-label')).toBe('Step 3 of 4: where this stands')
    // The dots alone: the fraction a computer draws beside them gives its room to the press.
    expect(screen.getByTestId('lien-step-mark').textContent).toBe('')
    // With a press of his own, the press names the step (*Approve*) and the words stay out of its way.
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy()
    expect(document.querySelector('[data-lien-next-up-step-words]')).toBeNull()
    cleanup()
    render(<LienDeskNextUp rows={[row({ action: 'approve', button: null })]} loading={false} isMobile onAct={() => {}} />)
    expect(document.querySelector('[data-lien-next-up-step-words]')!.textContent).toBe('Approve · leader')
    cleanup()
    render(<LienDeskNextUp rows={[row({ action: 'draft', button: 'Open the notice' })]} loading={false} isMobile={false} onAct={() => {}} />)
    expect(screen.queryByTestId('lien-step-row')).toBeNull()
    expect(screen.getByTestId('lien-step-mark')).toBeTruthy()
    // A computer's row has its own column for the state and no step words beside the dots.
    expect(document.querySelector('[data-lien-next-up-step-words]')).toBeNull()
  })

  it('a phone groups the rows by the day they are due, each head with how long is left and the money, and a row says what its job owes (punch list #352, PR 3)', () => {
    const rows = [
      row({ key: 'notice:a', jobId: 'a', title: '412 · Oak Hollow', dueOn: '2026-11-16', daysLeft: 3 }),
      row({ key: 'notice:b', jobId: 'b', title: '437 · Larkspur lot 9', dueOn: '2026-11-16', daysLeft: 3 }),
      row({ key: 'notice:c', jobId: 'c', title: '455 · Finch Ln', dueOn: '2026-12-15', daysLeft: 32, group: 'coming', severity: 'quiet' }),
    ]
    const owed: Record<string, number> = { a: 8400, b: 6125 }
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={() => {}} amountFor={(r) => (r.jobId ? owed[r.jobId] ?? null : null)} />)
    const heads = Array.from(document.querySelectorAll('[data-lien-phone-group] h3')).map((h) => h.textContent)
    expect(heads).toEqual(['Due Mon Nov 16 · 23 days$14,525', 'Due Tue Dec 15 · 132 days'])
    expect(Array.from(document.querySelectorAll('[data-lien-phone-group]')).map((el) => el.getAttribute('data-lien-phone-group'))).toEqual(['day:2026-11-16', 'day:2026-12-15'])
    const first = document.querySelector('[data-lien-next-up-row="notice:a"]') as HTMLElement
    expect(first.getAttribute('data-layout')).toBe('columns')
    expect(first.querySelector('[data-lien-next-up-amount]')!.textContent).toBe('$8,400')
    // The day is on the head, so the row does not say it again.
    expect(first.querySelector('[data-lien-next-up-sub]')!.textContent).not.toMatch(/Nov 16|days left/)
    // A job with nothing known draws no amount.
    expect(document.querySelector('[data-lien-next-up-row="notice:c"] [data-lien-next-up-amount]')).toBeNull()
    cleanup()
    // A computer keeps the desk's own groups; since v2.7372 its row carries the money too, and a job with nothing known draws none.
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} amountFor={(r) => (r.jobId ? owed[r.jobId] ?? null : null)} />)
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-group] h3')).map((h) => h.textContent)).toEqual(['Needs you now · 2', 'Coming up · 1'])
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-amount]')).map((el) => el.textContent)).toEqual(['$8,400', '$6,125'])
    expect(document.querySelector('[data-lien-next-up-row="notice:c"] [data-lien-next-up-amount]')).toBeNull()
    expect(document.querySelector('[data-lien-phone-group]')).toBeNull()
  })

  it('the day reads late, today, or days left', () => {
    expect(lienNextUpDueWords({ dueOn: '2026-10-01', daysLeft: -4 })).toBe('Oct 1 · 4 days late')
    expect(lienNextUpDueWords({ dueOn: '2026-10-04', daysLeft: -1 })).toBe('Oct 4 · 1 day late')
    expect(lienNextUpDueWords({ dueOn: '2026-10-05', daysLeft: 0 })).toBe('Oct 5 · today')
    expect(lienNextUpDueWords({ dueOn: '2026-10-06', daysLeft: 1 })).toBe('Oct 6 · 1 day left')
    expect(lienNextUpDueWords({ dueOn: null, daysLeft: null })).toBe('')
  })
})

describe('LienDeskNextUp · the job as a door (v2.4628)', () => {
  it('with onOpenJob the number and name are a text button that opens the job and not the row; a GC run row stays plain', () => {
    const onAct = vi.fn()
    const onOpenJob = vi.fn()
    const rows = [row({}), row({ key: 'run:gc1', jobId: null, title: 'Lowbeck Contracting', sub: '2 notices approved · to print', action: 'send_run', button: 'Print and mail 2', target: { open: 'run', gcId: 'gc1' } })]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} onOpenJob={onOpenJob} />)
    const door = screen.getByTestId('lien-next-up-job-j1')
    expect(door.tagName).toBe('BUTTON')
    expect(door.textContent).toBe('650 · AXO Schertz')
    expect(door.className).toBe('lienJobDoor')
    expect(door.getAttribute('title')).toBe('Open the job: its history, its bills and Edit')
    fireEvent.click(door)
    expect(onOpenJob).toHaveBeenCalledWith('j1')
    expect(onAct).not.toHaveBeenCalled()
    // The run row names a GC, not a job: plain words, and the row still opens on a press.
    const run = document.querySelector('[data-lien-next-up-row="run:gc1"]') as HTMLElement
    expect(within(run).queryByRole('button', { name: 'Lowbeck Contracting' })).toBeNull()
    fireEvent.click(run)
    expect(onAct).toHaveBeenCalledTimes(1)
  })
  it('with zoomFor the number is its own press to the paper’s stage (v2.7333) and the name stays the job’s door; a row the Board has no chip for keeps the one door', () => {
    const onAct = vi.fn()
    const onOpenJob = vi.fn()
    const press = vi.fn()
    const rows = [row({}), row({ key: 'notice:j2', jobId: 'j2', title: '651 · Tune 5' })]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} onOpenJob={onOpenJob} zoomFor={(r) => (r.jobId === 'j1' ? { press, words: 'Open the notice' } : null)} />)
    const zoom = screen.getByTestId('lien-next-up-zoom-j1')
    expect(zoom.textContent).toBe('650')
    expect(zoom.getAttribute('title')).toBe('Open the notice')
    fireEvent.click(zoom)
    expect(press).toHaveBeenCalledTimes(1)
    expect(onAct).not.toHaveBeenCalled()
    const name = screen.getByTestId('lien-next-up-job-j1')
    expect(name.textContent).toBe('AXO Schertz')
    fireEvent.click(name)
    expect(onOpenJob).toHaveBeenCalledWith('j1')
    expect(screen.queryByTestId('lien-next-up-zoom-j2')).toBeNull()
    expect(screen.getByTestId('lien-next-up-job-j2').textContent).toBe('651 · Tune 5')
    // One shape for the name (v2.9404): the one door takes the row's size, not the stylesheet's button size, and the
    // split name keeps the spaces round its dot, which a flex row drops from a piece of its own.
    const oneDoor = screen.getByTestId('lien-next-up-job-j2')
    expect(oneDoor.style.fontSize).toBe('inherit')
    expect(oneDoor.style.lineHeight).toBe('inherit')
    const dot = document.querySelector('[data-lien-next-up-dot]') as HTMLElement
    expect(dot.textContent).toBe(' · ')
    expect(dot.style.whiteSpace).toBe('pre')
  })
  it('without onOpenJob the title is plain words, as before', () => {
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile={false} onAct={() => {}} />)
    expect(screen.queryByTestId('lien-next-up-job-j1')).toBeNull()
    expect(screen.getByText('650 · AXO Schertz').tagName).toBe('SPAN')
  })
  it('on a phone the card\u2019s title is the same door', () => {
    const onOpenJob = vi.fn()
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile onAct={() => {}} onOpenJob={onOpenJob} />)
    fireEvent.click(screen.getByTestId('lien-next-up-job-j1'))
    expect(onOpenJob).toHaveBeenCalledWith('j1')
  })

  it('a phone’s day heading sticks under the flow’s pinned line (punch list #428): its top is the height the desk sets on the scroller, and the top itself with nothing pinned', () => {
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile onAct={() => {}} onOpenJob={() => {}} />)
    const head = document.querySelector('[data-lien-phone-group] h3') as HTMLElement
    expect([head.style.position, head.style.top, head.style.zIndex]).toEqual(['sticky', 'var(--lien-pinned-top, 0px)', '1'])
  })

  it('on a phone with a job screen to open (punch list #352, PR 4): the row, its name and its dots open the job’s own screen; the press and the chip keep their own doors', () => {
    const on = { row: vi.fn(), job: vi.fn(), act: vi.fn(), paper: vi.fn() }
    const r = row({})
    render(<LienDeskNextUp rows={[r]} loading={false} isMobile onAct={on.act} onOpenJob={on.job} onOpenPaper={on.paper} onOpenRow={on.row} />)
    // The name is the press that opens the screen; the door to the Job window moved onto the screen.
    expect(screen.queryByTestId('lien-next-up-job-j1')).toBeNull()
    const name = screen.getByRole('button', { name: '650 · AXO Schertz: where it stands' })
    fireEvent.click(name)
    expect(on.row).toHaveBeenCalledTimes(1)
    expect(on.row).toHaveBeenLastCalledWith(r)
    // A tap anywhere on the row is the same press.
    fireEvent.click(document.querySelector('[data-lien-next-up-sub]')!)
    expect(on.row).toHaveBeenCalledTimes(2)
    // The dots open the screen in place of the step card's sheet.
    fireEvent.click(screen.getByTestId('lien-step-mark'))
    expect(on.row).toHaveBeenCalledTimes(3)
    expect(screen.queryByTestId('lien-step-card')).toBeNull()
    // The row's own press and its chip do what they did, and do not open the screen.
    fireEvent.click(screen.getByRole('button', { name: 'Open the notice' }))
    expect(on.act).toHaveBeenCalledWith(r)
    fireEvent.click(screen.getByTestId('lien-next-up-paper-j1-notice'))
    expect(on.paper).toHaveBeenCalledWith(r)
    expect(on.row).toHaveBeenCalledTimes(3)
    expect(on.job).not.toHaveBeenCalled()
  })

  it('a computer never opens the job screen: the name stays the job’s door and a press on the row acts', () => {
    const on = { row: vi.fn(), job: vi.fn(), act: vi.fn() }
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile={false} onAct={on.act} onOpenJob={on.job} onOpenRow={on.row} />)
    fireEvent.click(screen.getByTestId('lien-next-up-job-j1'))
    expect(on.job).toHaveBeenCalledWith('j1')
    fireEvent.click(document.querySelector('[data-lien-next-up-row]')!)
    expect(on.act).toHaveBeenCalledTimes(1)
    expect(on.row).not.toHaveBeenCalled()
  })
})

describe('LienDeskNextUp · the steps (v2.4631)', () => {
  const rows = [
    row({ action: 'find_owner', sub: 'Needs the owner of record', button: 'Find the owner' }),
    row({ key: 'notice:j2', jobId: 'j2', title: '651 · AXO Schertz II' }),
    row({ key: 'notice:j3', jobId: 'j3', title: '652 · Tune 5', action: 'approve', sub: 'Waiting on your approval', button: 'Approve' }),
    row({ key: 'affidavit:j4', jobId: 'j4', kind: 'affidavit', title: '977 · Stonewick', action: 'fix_property', sub: 'Affidavit · the property record is not complete', button: 'Fix the property', target: { open: 'affidavits', jobId: 'j4' } }),
  ]
  it('draws no rail above the rows since v2.7332: the Board at the top of To do holds the steps, and a row keeps its dots', () => {
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} viewerIsLeader />)
    expect(screen.queryByTestId('lien-step-rails')).toBeNull()
    expect(document.querySelectorAll('[data-testid^="lien-step-rail-"]')).toHaveLength(0)
    expect(screen.queryByTestId('lien-step-brief')).toBeNull()
    expect(screen.getAllByTestId('lien-step-mark')).toHaveLength(4)
    // The list is the day groups and nothing else sorts it.
    const titles = Array.from(document.querySelectorAll('[data-lien-next-up-group] h3')).map((h) => h.textContent)
    expect(titles).toEqual(['Only you can approve · 1', 'Needs you now · 3'])
    cleanup()
    // A phone has no folded Steps of each paper row either.
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={() => {}} />)
    expect(screen.queryByTestId('lien-step-rails-fold')).toBeNull()
  })
  it('every row wears four dots and its fraction; hovering them opens the card beside, with the ladder written out and no press of its own', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} factsFor={() => ({ ownerName: 'Elwick Holdings LLC', viewerIsLeader: true })} viewerIsLeader />)
    expect(screen.getAllByTestId('lien-step-mark')).toHaveLength(4)
    // By row, not by place: the leader's approval leads the list since punch list #101 PR 3.
    const markOf = (key: string) => within(document.querySelector(`[data-lien-next-up-row="${key}"]`) as HTMLElement).getByTestId('lien-step-mark')
    const marks = [null, null, markOf('notice:j3'), markOf('affidavit:j4')]
    expect(marks[2]!.textContent).toBe('3/4')
    expect(screen.queryByTestId('lien-step-card')).toBeNull()
    fireEvent.mouseEnter(marks[2]!)
    const card = screen.getByTestId('lien-step-card')
    expect(card.getAttribute('data-place')).toBe('beside')
    expect(screen.getByTestId('lien-step-card-title').textContent).toBe('652 · Tune 5')
    expect(screen.getByTestId('lien-step-card-deadline').textContent).toBe('In the mail by Oct 9 · 4 days left')
    expect(screen.getAllByTestId('lien-step-card-item').map((el) => el.getAttribute('data-state'))).toEqual(['done', 'done', 'now', 'todo'])
    expect(card.textContent).toContain('Elwick Holdings LLC, from the property record.')
    expect(screen.getByTestId('lien-step-card-foot').textContent).toBe('Step 3 of 4 · 2 done · 2 to go')
    // Finding 742 (v2.9125): the card opened under a pointer, so it is words only. It carries no press that writes
    // and takes none, so a press aimed at what it covers reaches it. The row keeps its own press.
    expect(screen.queryByTestId('lien-step-card-act')).toBeNull()
    expect(within(card).queryAllByRole('button')).toHaveLength(0)
    expect(card.style.pointerEvents).toBe('none')
    expect(onAct).not.toHaveBeenCalled()
    fireEvent.mouseLeave(marks[2]!)
    // Esc closes a card and nothing else.
    fireEvent.mouseEnter(marks[3]!)
    expect(screen.getByTestId('lien-step-card-blocked').textContent).toBe('Blocked by: the property record')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('lien-step-card')).toBeNull()
  })
  it('on a phone a tap on the dots opens the card as a sheet with a Close', () => {
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={() => {}} />)
    const mark = screen.getAllByTestId('lien-step-mark')[0] as HTMLButtonElement
    expect(mark.style.minHeight).toBe('40px')
    fireEvent.click(mark)
    expect(screen.getByTestId('lien-step-card').getAttribute('data-place')).toBe('sheet')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('lien-step-card')).toBeNull()
  })
  it('a phone’s sheet opens on a tap, so it keeps the row’s press and takes it (v2.9125, finding 742)', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={onAct} />)
    const mark = within(document.querySelector('[data-lien-next-up-row="notice:j3"]') as HTMLElement).getByTestId('lien-step-mark')
    fireEvent.click(mark)
    const sheet = screen.getByTestId('lien-step-card')
    expect(sheet.style.pointerEvents).toBe('')
    fireEvent.click(screen.getByTestId('lien-step-card-act'))
    expect(onAct).toHaveBeenCalledTimes(1)
    expect(onAct.mock.calls[0]![0].key).toBe('notice:j3')
    expect(screen.queryByTestId('lien-step-card')).toBeNull()
  })
})

describe('LienDeskNextUp · the chip as a door to the paper (v2.4632)', () => {
  it('finding 904: a lien in place and a release owed keep a plain chip, never a door to a notice', () => {
    const onOpenPaper = vi.fn()
    const rows = [
      row({ key: 'counsel:a7', kind: 'suit', jobId: 'j7', title: '707 · ZZ Test Maple Row', sub: 'Call counsel', action: 'call_counsel', button: 'Call counsel', target: { open: 'counsel', affidavitId: 'a7' } }),
      row({ key: 'release:a8', kind: 'release', jobId: 'j8', title: '708 · ZZ Test Elm Row', sub: 'Release owed', action: 'draft', button: 'Open', target: { open: 'payoffs' } }),
    ]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={vi.fn()} onOpenPaper={onOpenPaper} gapsFor={() => 2} />)
    expect(screen.queryByTestId('lien-next-up-paper-j7-suit')).toBeNull()
    expect(screen.queryByTestId('lien-next-up-paper-j8-release')).toBeNull()
    expect(document.querySelector('.lienPaperDoor')).toBeNull()
    expect(document.querySelectorAll('[data-lien-next-up-paper]').length).toBe(2)
  })

  it('with onOpenPaper the chip is a button that opens the paper and not the row, wears the gap count or a tick; a run row and retainage stay plain', () => {
    const onAct = vi.fn()
    const onOpenPaper = vi.fn()
    const rows = [
      row({ action: 'find_owner', sub: 'Needs the owner of record', button: 'Find the owner' }),
      row({ key: 'notice:j2', jobId: 'j2', title: '651 · AXO Schertz II', action: 'approve', button: 'Approve' }),
      row({ key: 'run:gc1', jobId: null, title: 'Lowbeck Contracting', action: 'send_run', button: 'Print and mail 2', target: { open: 'run', gcId: 'gc1' } }),
      row({ key: 'retainage:j3', jobId: 'j3', kind: 'retainage', title: '700 · Retainage', action: 'draft', button: 'Open the notice', target: { open: 'retainage', jobId: 'j3' } }),
    ]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={onAct} onOpenPaper={onOpenPaper} gapsFor={(r) => (r.jobId === 'j1' ? 1 : 0)} />)
    const door = screen.getByTestId('lien-next-up-paper-j1-notice')
    expect(door.tagName).toBe('BUTTON')
    expect(door.className).toBe('lienPaperDoor')
    expect(door.getAttribute('title')).toBe('Open the notice as it stands: 1 detail missing')
    expect(within(door).getByTestId('lien-paper-gap-count').textContent).toBe('1')
    expect(within(screen.getByTestId('lien-next-up-paper-j2-notice')).getByTestId('lien-paper-gap-ok')).toBeTruthy()
    fireEvent.click(door)
    expect(onOpenPaper).toHaveBeenCalledTimes(1)
    expect(onOpenPaper.mock.calls[0]![0].key).toBe('notice:j1')
    expect(onAct).not.toHaveBeenCalled()
    expect(screen.queryByTestId('lien-next-up-paper-j3-retainage')).toBeNull()
    const run = document.querySelector('[data-lien-next-up-row="run:gc1"]') as HTMLElement
    expect(within(run).queryByRole('button', { name: /Monthly notice/ })).toBeNull()
  })
  it('without onOpenPaper the chip is the plain tag', () => {
    render(<LienDeskNextUp rows={[row({})]} loading={false} isMobile={false} onAct={() => {}} />)
    expect(screen.queryByTestId('lien-next-up-paper-j1-notice')).toBeNull()
    expect(screen.getByText('Monthly notice').tagName).toBe('SPAN')
  })
})

describe('LienDeskNextUp · the printed run (punch list #101)', () => {
  const run = row({
    key: 'run:printed', jobId: null, gcId: null, title: '19 notices printed Oct 7', sub: 'Mailed? Type each envelope’s number. Not mailing them? Take the run back.', action: 'record_mailing', button: 'Enter mail numbers', target: { open: 'run', gcId: null },
    secondary: { words: 'Take back…', target: { open: 'run', gcId: null, takeBack: true } },
    jobs: [{ jobId: 'j2', title: '712 · Cedar Park', dueOn: '2026-10-15' }, { jobId: 'j3', title: '715 · Leander', dueOn: '2026-11-15' }],
  })
  it('one row tagged with its paper, two buttons, its jobs folded until pressed, each a door to its job', () => {
    const onAct = vi.fn()
    const onOpenJob = vi.fn()
    render(<LienDeskNextUp rows={[run]} loading={false} isMobile={false} onAct={onAct} onOpenJob={onOpenJob} />)
    const el = document.querySelector('[data-lien-next-up-row="run:printed"]') as HTMLElement
    // The run says its paper as a row of one does (v2.9335): its own words carry the count.
    expect(el.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Monthly notice')
    expect(el.textContent).toContain('19 notices printed Oct 7')
    fireEvent.click(within(el).getByRole('button', { name: 'Take back…' }))
    expect(onAct.mock.calls[0]![0].target).toEqual({ open: 'run', gcId: null, takeBack: true })
    fireEvent.click(within(el).getByRole('button', { name: 'Enter mail numbers' }))
    expect(onAct.mock.calls[1]![0].target).toEqual({ open: 'run', gcId: null })
    expect(document.querySelector('[data-lien-next-up-fold-body]')).toBeNull()
    fireEvent.click(within(el).getByRole('button', { name: '▸ The 2 jobs' }))
    expect(onAct).toHaveBeenCalledTimes(2)
    const body = document.querySelector('[data-lien-next-up-fold-body="run:printed"]') as HTMLElement
    expect(body.textContent).toContain('712 · Cedar Park')
    expect(body.textContent).toContain('Oct 15')
    fireEvent.click(screen.getByTestId('lien-next-up-job-j3'))
    expect(onOpenJob).toHaveBeenCalledWith('j3')
    expect(onAct).toHaveBeenCalledTimes(2)
  })
  it('the find opens the fold; a phone draws the run’s second press as a quiet line under the words, and its jobs across the whole row', () => {
    render(<LienDeskNextUp rows={[run]} loading={false} isMobile onAct={() => {}} foldsOpen />)
    const body = document.querySelector('[data-lien-next-up-fold-body="run:printed"]') as HTMLElement
    expect(body).toBeTruthy()
    const back = screen.getByRole('button', { name: 'Take back…' }) as HTMLButtonElement
    expect(back.style.minHeight).toBe(`${LIEN_PHONE_QUIET_MIN_HEIGHT}px`)
    expect(back.closest('[data-lien-next-up-quiet]')).toBeTruthy()
    // The fold is the row's own last line, across both columns, so the jobs have the row's whole width.
    expect((body.parentElement as HTMLElement).style.gridColumn).toBe('1 / -1')
    expect(body.closest('[data-lien-next-up-words]')).toBeNull()
  })
})

describe('LienDeskNextUp · only you can approve, first (punch list #101 PR 3)', () => {
  it('the leader’s approvals lead under their own title; the office’s stand under the leader’s name, above the rows on track (v2.7371; last until then)', () => {
    const approve = row({ key: 'notice:j2', jobId: 'j2', title: '744 · Pecan St', action: 'approve', button: 'Approve', sub: 'Waiting on your approval', dueOn: '2026-11-15', daysLeft: 41, severity: 'quiet', group: 'coming' })
    render(<LienDeskNextUp rows={[row({}), approve]} loading={false} isMobile={false} onAct={() => {}} />)
    const titles = Array.from(document.querySelectorAll('[data-lien-next-up-group] h3')).map((h) => h.textContent)
    expect(titles).toEqual(['Only you can approve · 1', 'Needs you now · 1'])
    cleanup()
    render(<LienDeskNextUp rows={[row({}), { ...approve, button: null, sub: 'Waiting on Sam' }]} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" />)
    // One head over the parts, then each part's own: the approvals that wait, then what is on track.
    expect((document.querySelector('[data-lien-next-up-now-head]') as HTMLElement).textContent).toBe('Needs you now · 1and 1 waiting on Sam to approve')
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-group]')).map((g) => [g.getAttribute('data-lien-next-up-group'), g.getAttribute('data-part'), g.querySelector('h4')?.textContent])).toEqual([
      ['waiting', 'yes', 'Waiting on Sam to approve · 1'],
      ['now', 'yes', 'On track · 1'],
    ])
  })
})

describe('LienDeskNextUp · Needs you now in three parts (v2.7371, punch list #362 step 2)', () => {
  const owner = row({ key: 'notice:j1', jobId: 'j1', title: '372 · ZZ Cedar Row', sub: 'Needs the owner of record', action: 'find_owner', button: 'Find the owner' })
  const facts = row({ key: 'affidavit:j9', kind: 'affidavit', jobId: 'j9', title: '1077 · ZZ Locks', sub: 'Affidavit · the property record is not complete', action: 'fix_property', button: 'Fix the property' })
  const waits = row({ key: 'notice:j2', jobId: 'j2', title: '891 · ZZ Builders', action: 'approve', button: null, sub: 'Waiting on Sam · since Oct 7' })
  const small = row({ key: 'affidavit:j3', kind: 'affidavit', jobId: 'j3', title: '1052 · ZZ Sample Rd', sub: 'Affidavit approved · ready to file', action: 'file_affidavit', button: 'File the affidavit' })
  const big = row({ key: 'affidavit:j4', kind: 'affidavit', jobId: 'j4', title: '1024 · ZZ Marlow', sub: 'Affidavit approved · ready to file', action: 'file_affidavit', button: 'File the affidavit' })
  const later = row({ key: 'notice:j5', jobId: 'j5', title: '1123 · ZZ Lake Dr', dueOn: '2026-11-16', daysLeft: 42, severity: 'quiet', group: 'coming' })
  const risk = (r: LienNextUpRow) => ({ 'notice:j1': 4, 'affidavit:j9': 3 })[r.key] ?? null
  const amountFor = (r: LienNextUpRow) => ({ j3: 610, j4: 9400 })[r.jobId ?? ''] ?? null
  const rows = [small, owner, waits, big, facts, later]
  const riskLabel = (n: number) => `Will not make tomorrow as ${n === 1 ? 'it stands' : 'they stand'}`
  const parts = () => Array.from(document.querySelectorAll('[data-lien-next-up-group]')).map((g) => [g.getAttribute('data-lien-next-up-group'), (g.querySelector('h4, h3') as HTMLElement).textContent, Array.from(g.querySelectorAll('[data-lien-next-up-row]')).map((r) => r.getAttribute('data-lien-next-up-row'))])

  it('first what will not make its day, the longest road first; then waiting on the leader; then on track, largest first; Coming up follows', () => {
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" risk={risk} riskLabel={riskLabel} amountFor={amountFor} />)
    expect((document.querySelector('[data-lien-next-up-now-head]') as HTMLElement).textContent).toBe('Needs you now · 4and 1 waiting on Sam to approve')
    expect(parts()).toEqual([
      ['risk', 'Will not make tomorrow as they stand · 2', ['notice:j1', 'affidavit:j9']],
      ['waiting', 'Waiting on Sam to approve · 1', ['notice:j2']],
      ['now', 'On track · 2', ['affidavit:j4', 'affidavit:j3']],
      ['coming', 'Coming up · 1', ['notice:j5']],
    ])
    // The head stands once, before the first part.
    expect(document.querySelectorAll('[data-lien-next-up-now-head]')).toHaveLength(1)
    expect(document.querySelector('[data-lien-next-up-group="coming"]')!.getAttribute('data-part')).toBeNull()
  })

  it('the waiting head carries one press that reminds the leader; dead it reads why and does nothing; busy it says so', () => {
    const onPress = vi.fn()
    const view = render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" risk={risk} remind={{ button: 'Remind Sam of 1 paper', dead: false, onPress }} />)
    const press = () => document.querySelector('[data-lien-next-up-remind]') as HTMLButtonElement
    expect(press().textContent).toBe('Remind Sam of 1 paper')
    // It sits on the waiting head and nowhere else, and the head keeps its own words.
    expect(document.querySelectorAll('[data-lien-next-up-remind]')).toHaveLength(1)
    expect(document.querySelector('[data-lien-next-up-group="waiting"]')!.contains(press())).toBe(true)
    expect((document.querySelector('[data-lien-next-up-group="waiting"] h4') as HTMLElement).textContent).toBe('Waiting on Sam to approve · 1')
    fireEvent.click(press())
    expect(onPress).toHaveBeenCalledTimes(1)
    view.rerender(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" risk={risk} remind={{ button: 'Reminded at 2:14 PM', dead: true, onPress }} />)
    expect(press().textContent).toBe('Reminded at 2:14 PM')
    expect(press().disabled).toBe(true)
    fireEvent.click(press())
    expect(onPress).toHaveBeenCalledTimes(1)
    view.rerender(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" risk={risk} remind={{ button: 'Remind Sam of 1 paper', dead: false, busy: true, onPress }} />)
    expect(press().textContent).toBe('Reminding…')
    expect(press().disabled).toBe(true)
  })

  it('with no press handed in the waiting head is words alone, and a desk with nothing at risk or waiting keeps its one head', () => {
    const view = render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} waitingOn="Sam" risk={risk} />)
    expect(document.querySelector('[data-lien-next-up-remind]')).toBeNull()
    view.unmount()
    render(<LienDeskNextUp rows={[small, big, later]} loading={false} isMobile={false} onAct={() => {}} risk={() => null} />)
    expect(document.querySelector('[data-lien-next-up-now-head]')).toBeNull()
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-group] h3')).map((h) => h.textContent)).toEqual(['Needs you now · 2', 'Coming up · 1'])
  })

  it('on a phone the rows at risk lead their day, the waiting rows follow the days that need a person, and the press sits under their head a thumb tall', () => {
    const onPress = vi.fn()
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={() => {}} waitingOn="Sam" risk={risk} amountFor={amountFor} remind={{ button: 'Remind Sam of 1 paper', dead: false, onPress }} />)
    const groups = Array.from(document.querySelectorAll('[data-lien-phone-group]')).map((g) => [g.getAttribute('data-lien-phone-group'), Array.from(g.querySelectorAll('[data-lien-next-up-row]')).map((r) => r.getAttribute('data-lien-next-up-row'))])
    expect(groups).toEqual([
      ['day:2026-10-09', ['notice:j1', 'affidavit:j9', 'affidavit:j4', 'affidavit:j3']],
      ['waiting', ['notice:j2']],
      ['day:2026-11-16', ['notice:j5']],
    ])
    const press = document.querySelector('[data-lien-next-up-remind]') as HTMLButtonElement
    expect(press.style.minHeight).toBe('40px')
    expect(document.querySelector('[data-lien-phone-group="waiting"]')!.contains(press)).toBe(true)
    fireEvent.click(press)
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe('LienDeskNextUp · the REMINDERS strip (punch list #262)', () => {
  const reminders = {
    counts: [2, 1, 1, 2] as [number, number, number, number],
    waiting: 1,
    scheduled: 0,
    rows: [
      { jobId: 'j1', title: '744 · Castell', step: 1 as const, state: 'due' as const, words: 'day 21 · nothing since the packet', day: 21, counted: true },
      { jobId: 'j5', title: '752 · Pecan Grove', step: 1 as const, state: 'due' as const, words: 'day 29 · nothing since the packet', day: 29, counted: true },
      { jobId: 'j6', title: '760 · Harlan Homes', step: 1 as const, state: 'waiting' as const, words: 'day 4 · courtesy from day 7', day: 4, counted: false },
      { jobId: 'j7', title: '741 · Ridgeway', step: 2 as const, state: 'sent' as const, words: 'courtesy sent Nov 2 by email and text', day: 9, counted: true },
      { jobId: 'j8', title: '733 · Castell II', step: 3 as const, state: 'two_drafting' as const, words: 'the attorney’s letter · unresponsive · drafting', day: 16, counted: true },
      { jobId: 'j9', title: '729 · Pecan Grove II', step: 4 as const, state: 'paid' as const, words: 'paid', day: 30, counted: true },
      { jobId: 'j10', title: '706 · Selwick', step: 4 as const, state: 'owner_called' as const, words: 'owner called Nov 1', day: 22, counted: true },
    ],
  }
  const rows = [
    row({ action: 'find_owner', sub: 'Needs the owner of record', button: 'Find the owner', key: 'notice:j2', jobId: 'j2', title: '651 · AXO Schertz II' }),
    row({ key: 'courtesy:j1', title: '744 · Castell', action: 'courtesy', button: 'Send a courtesy notice', sub: 'day 21 · nothing since the packet', dueOn: null, daysLeft: null, severity: 'red', target: { open: 'notices', jobId: 'j1', pile: 'sent' }, reminder: reminders.rows[0] }),
    row({ key: 'courtesy:j5', jobId: 'j5', title: '752 · Pecan Grove', action: 'courtesy', button: 'Send a courtesy notice', sub: 'day 29 · nothing since the packet', dueOn: null, daysLeft: null, severity: 'red', target: { open: 'notices', jobId: 'j5', pile: 'sent' }, reminder: reminders.rows[1] }),
  ]
  // The violet rail, its brief, the timeline and the no-row list left with v2.7332 (the Board); the rows keep their heading and their dots.
  it('the courtesy rows read under Reminders, not Needs you now, and their dots read on the REMINDERS ladder', () => {
    render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={() => {}} viewerIsLeader />)
    expect(document.querySelectorAll('[data-testid^="lien-step-rail-"]')).toHaveLength(0)
    const titles = Array.from(document.querySelectorAll('[data-lien-next-up-group] h3')).map((h) => h.textContent)
    expect(titles).toEqual(['Needs you now · 1', 'Reminders · 2'])
    const group = screen.getByRole('region', { name: 'Reminders' })
    expect(within(group).getAllByRole('button', { name: 'Send a courtesy notice' })).toHaveLength(2)
    const mark = within(document.querySelector('[data-lien-next-up-row="courtesy:j1"]') as HTMLElement).getByTestId('lien-step-mark')
    expect(mark.textContent).toBe('1/4')
  })
  it('a notice paying it down (PR 3 of #274): its row asks what they promised', () => {
    const paying = { jobId: 'j7', title: '741 · Ridgeway', step: 2 as const, state: 'paying' as const, words: 'paying it down · $4,000 paid Nov 3 · $8,045 still owed', day: 20, counted: true, why: 'paying it down' }
    const promiseRow = row({ key: 'promise:j7', jobId: 'j7', title: '741 · Ridgeway', action: 'promise', button: 'Record what they promised', sub: paying.words, dueOn: null, daysLeft: null, severity: 'amber', target: { open: 'notices', jobId: 'j7', pile: 'sent' }, reminder: paying })
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={[...rows, promiseRow]} loading={false} isMobile={false} onAct={onAct} />)
    const group = screen.getByRole('region', { name: 'Reminders' })
    fireEvent.click(within(group).getByRole('button', { name: 'Record what they promised' }))
    expect(onAct.mock.calls[0]![0]).toMatchObject({ action: 'promise', jobId: 'j7' })
    expect(within(document.querySelector('[data-lien-next-up-row="promise:j7"]') as HTMLElement).getByTestId('lien-step-mark').textContent).toBe('2/4')
  })
  it('at 375 wide a courtesy row wears the reminder dots with its step’s name', () => {
    render(<LienDeskNextUp rows={rows} loading={false} isMobile onAct={() => {}} />)
    expect(screen.queryByTestId('lien-step-rails-fold')).toBeNull()
    const card = document.querySelector('[data-lien-next-up-row="courtesy:j1"]') as HTMLElement
    // The card is three lines (punch list #352, PR 3): the dots stand in for the four violet tiles, with the step's name beside them.
    expect(within(card).getByTestId('lien-step-mark').getAttribute('aria-label')).toBe('Step 1 of 4: where this stands')
    expect(within(card).getByTestId('lien-step-mark').textContent).toBe('')
  })
})

describe('LienDeskNextUp · the doors beside a row whose notice on record still owes a month (punch list #353, part 2)', () => {
  const owed = row({
    sub: 'September 2026 has no notice. The one on record names April, June, July and August 2026.',
    doors: [
      { words: 'The paper named September 2026 too', target: { open: 'notice_record_months', jobId: 'j1', months: ['2026-09'] } },
      { words: 'Change the last day of work…', target: { open: 'lien_window', jobId: 'j1', tab: 'notice', openLastWork: true } },
    ],
  })
  it('draws each door as its own press, each acting on the row with that door’s target, beside the draft press', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={[owed]} loading={false} isMobile={false} onAct={onAct} />)
    const el = document.querySelector('[data-lien-next-up-row="notice:j1"]') as HTMLElement
    expect(el.textContent).toContain('September 2026 has no notice.')
    fireEvent.click(within(el).getByRole('button', { name: 'The paper named September 2026 too' }))
    expect(onAct.mock.calls[0]![0].target).toEqual({ open: 'notice_record_months', jobId: 'j1', months: ['2026-09'] })
    fireEvent.click(within(el).getByRole('button', { name: 'Change the last day of work…' }))
    expect(onAct.mock.calls[1]![0].target).toEqual({ open: 'lien_window', jobId: 'j1', tab: 'notice', openLastWork: true })
    fireEvent.click(within(el).getByRole('button', { name: 'Open the notice' }))
    expect(onAct.mock.calls[2]![0].target).toEqual({ open: 'notices', jobId: 'j1', pile: 'to_draft' })
    expect(el.querySelectorAll('[data-lien-next-up-door]')).toHaveLength(2)
  })
})

describe('LienDeskNextUp · a computer’s row in two lines (v2.7372, punch list #362 step 3)', () => {
  const ready = row({ key: 'affidavit:j3', kind: 'affidavit', jobId: 'j3', title: '1052 · ZZ Service Visit, 12 Sample Rd', sub: 'Affidavit approved · ready to file', detail: '', action: 'file_affidavit', button: 'File the affidavit' })
  const facts = row({ key: 'affidavit:j9', kind: 'affidavit', jobId: 'j9', title: '1077 · ZZ Locks', sub: 'Affidavit · nobody has answered whether this home is a homestead', detail: 'Nobody has answered whether this home is a homestead.', action: 'fix_property', button: 'Answer the homestead question' })
  const send = row({ key: 'notice:j1', jobId: 'j1', title: '1110 · ZZ Oak Hollow', sub: 'Notice to send', detail: 'September 2026' })
  const late = row({ key: 'notice:j4', jobId: 'j4', title: '891 · ZZ Builders', sub: 'Notice to send', detail: 'August 2026', dueOn: '2026-10-01', daysLeft: -4 })
  const retainage = row({ key: 'retainage:j5', kind: 'retainage', jobId: 'j5', title: '700 · ZZ Pine St', sub: 'Retainage notice to send' })
  const stageFor = (r: LienNextUpRow) => ({ 'affidavit:j3': 'Ready to file', 'affidavit:j9': 'Needs the property facts', 'notice:j1': 'To send for Master approval', 'notice:j4': 'To send for Master approval' })[r.key] ?? null
  const noticeFor = (r: LienNextUpRow) => (r.key === 'affidavit:j3' ? { tone: 'ok' as const, words: 'Notice sent Oct 14' } : r.key === 'affidavit:j9' ? { tone: 'none' as const, words: 'No notice needed · contracted with the owner' } : null)
  const amountFor = (r: LienNextUpRow) => ({ j3: 610, j9: 240, j1: 2900 })[r.jobId ?? ''] ?? null
  const lineOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"] [data-lien-next-up-line]`) as HTMLElement
  const draw = () => render(<LienDeskNextUp rows={[ready, facts, send, late, retainage]} loading={false} isMobile={false} onAct={() => {}} stageFor={stageFor} noticeFor={noticeFor} amountFor={amountFor} />)

  it('under the job: the Board’s bin, the one thing to know, and where an affidavit’s notice stands; the row carries what it owes', () => {
    // Every row shares Oct 9, so the head carries the day and the lines are the words alone.
    render(<LienDeskNextUp rows={[ready, facts, send, retainage]} loading={false} isMobile={false} onAct={() => {}} stageFor={stageFor} noticeFor={noticeFor} amountFor={amountFor} />)
    expect(document.querySelector('[data-lien-next-up-row="affidavit:j3"]')!.getAttribute('data-layout')).toBe('two-line')
    // The stage says it all for a ready affidavit; its notice rides beside it.
    expect(lineOf('affidavit:j3').textContent).toBe('Ready to fileNotice sent Oct 14')
    expect(lineOf('affidavit:j3').querySelector('[data-lien-next-up-tag]')!.getAttribute('data-lien-next-up-tag')).toBe('ok')
    // The held paper asks its one question, on the row and on its button.
    expect(lineOf('affidavit:j9').textContent).toBe('Needs the property facts · Nobody has answered whether this home is a homestead.No notice needed · contracted with the owner')
    expect(within(document.querySelector('[data-lien-next-up-row="affidavit:j9"]') as HTMLElement).getByRole('button', { name: 'Answer the homestead question' })).toBeTruthy()
    expect(lineOf('notice:j1').textContent).toBe('To send for Master approval · September 2026')
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-amount]')).map((el) => el.textContent)).toEqual(['$610', '$240', '$2,900'])
  })

  it('the bin’s name is the door to the card the dots opened; a row with no bin keeps its dots and its words', () => {
    draw()
    // No dots on a row the Board has a bin for.
    expect(within(document.querySelector('[data-lien-next-up-row="affidavit:j3"]') as HTMLElement).queryByTestId('lien-step-mark')).toBeNull()
    const door = document.querySelector('[data-lien-next-up-stage="affidavit:j3"]') as HTMLButtonElement
    expect(door.textContent).toBe('Ready to file')
    expect(door.getAttribute('aria-label')).toBe('Ready to file: where this stands')
    fireEvent.click(door)
    expect(screen.getByTestId('lien-step-card')).toBeTruthy()
    // Retainage has no bin: its dots stand where the bin's name would, and its words are its own.
    const ret = document.querySelector('[data-lien-next-up-row="retainage:j5"]') as HTMLElement
    expect(within(ret).getByTestId('lien-step-mark')).toBeTruthy()
    expect(ret.querySelector('[data-lien-next-up-stage]')).toBeNull()
    expect(lineOf('retainage:j5').textContent).toContain('Retainage notice to send')
  })

  it('the head carries the day only when every row under it shares it; then a row says its day only when it is another', () => {
    // Four rows due Oct 9 and one four days late: two days, so the head carries none and each row says its own.
    const view = draw()
    expect(document.querySelector('[data-lien-next-up-head-day]')).toBeNull()
    expect(lineOf('notice:j4').querySelector('[data-lien-next-up-due]')!.textContent).toBe('Oct 1 · 4 days late')
    expect(lineOf('affidavit:j3').querySelector('[data-lien-next-up-due]')!.textContent).toBe('Oct 9 · 4 days left')
    view.unmount()
    render(<LienDeskNextUp rows={[ready, facts, send]} loading={false} isMobile={false} onAct={() => {}} stageFor={stageFor} />)
    expect(document.querySelector('[data-lien-next-up-head-day]')!.textContent).toBe('due Fri Oct 9 · 4 days left')
    expect(document.querySelector('[data-lien-next-up-due]')).toBeNull()
  })

  it('one press on the head over the rows on track is the door to the batch print; absent, the head has none', () => {
    const onPress = vi.fn()
    const view = render(<LienDeskNextUp rows={[ready, send]} loading={false} isMobile={false} onAct={() => {}} trackPress={{ button: 'Print 12 for notarization ›', onPress }} />)
    const press = document.querySelector('[data-lien-next-up-track-press]') as HTMLButtonElement
    expect(press.textContent).toBe('Print 12 for notarization ›')
    expect(document.querySelector('[data-lien-next-up-group="now"]')!.contains(press)).toBe(true)
    fireEvent.click(press)
    expect(onPress).toHaveBeenCalledTimes(1)
    view.unmount()
    render(<LienDeskNextUp rows={[ready, send]} loading={false} isMobile={false} onAct={() => {}} />)
    expect(document.querySelector('[data-lien-next-up-track-press]')).toBeNull()
  })

  it('a phone’s row is not the computer’s two lines: its own columns, its dots, no bin name', () => {
    render(<LienDeskNextUp rows={[ready]} loading={false} isMobile onAct={() => {}} stageFor={stageFor} noticeFor={noticeFor} />)
    const phone = document.querySelector('[data-lien-next-up-row="affidavit:j3"]') as HTMLElement
    expect(phone.getAttribute('data-layout')).toBe('columns')
    expect(phone.querySelector('[data-lien-next-up-stage]')).toBeNull()
    expect(within(phone).getByTestId('lien-step-mark')).toBeTruthy()
  })
})

describe('LienDeskNextUp · a computer’s list follows the Board (v2.7456, punch list #362 step 4)', () => {
  const BINS = {
    'notice:to_send': { key: 'notice:to_send', label: 'To send for Master approval', kind: 'notice' as const, order: 1 },
    'notice:awaiting': { key: 'notice:awaiting', label: 'Awaiting Master approval', kind: 'notice' as const, order: 2 },
    'affidavit:ready': { key: 'affidavit:ready', label: 'Ready to file', kind: 'affidavit' as const, order: 10 },
  }
  const binOf: Record<string, keyof typeof BINS> = { 'notice:j1': 'notice:to_send', 'notice:j2': 'notice:awaiting', 'affidavit:j3': 'affidavit:ready', 'affidavit:j4': 'affidavit:ready', 'affidavit:j5': 'affidavit:ready', 'notice:j6': 'notice:to_send' }
  const binFor = (r: LienNextUpRow) => (binOf[r.key] ? BINS[binOf[r.key]!] : null)
  const ready = (id: string, title: string) => row({ key: `affidavit:${id}`, kind: 'affidavit', jobId: id, title, sub: 'Affidavit approved · ready to file', detail: '', action: 'file_affidavit', button: 'File the affidavit', target: { open: 'affidavits', jobId: id } })
  const rows = [
    ready('j3', '1024 · ZZ Marlow, main house'),
    ready('j4', '1031 · ZZ Marlow, hilltop'),
    ready('j5', '1044 · ZZ Oak Hollow, barn'),
    row({ key: 'notice:j2', jobId: 'j2', title: '1101 · ZZ Builders, lot 7', sub: 'Waiting on Malachi', detail: 'Sent for approval Oct 5', action: 'approve', button: null }),
    row({}),
    row({ key: 'notice:j6', jobId: 'j6', title: '1123 · ZZ Service Visit', dueOn: '2026-11-16', daysLeft: 42, severity: 'quiet', group: 'coming' }),
  ]
  const folds = [{ bin: 'affidavit:ready', action: 'file_affidavit' as const, title: (n: number) => `${n} affidavits approved and ready to file`, sub: 'One stack for the notary, then the county clerk.', button: 'Print 3 for notarization ›', target: { open: 'affidavit_pile' as const, pile: 'ready' as const } }]
  const amountFor = (r: Pick<LienNextUpRow, 'jobId'>) => ({ j1: 900, j2: 1200, j3: 9400, j4: 6100, j5: 5200, j6: 700 })[r.jobId ?? ''] ?? null
  const draw = (over: Partial<Parameters<typeof LienDeskNextUp>[0]> = {}) => render(<LienDeskNextUp rows={rows} loading={false} isMobile={false} onAct={vi.fn()} waitingOn="Malachi" amountFor={amountFor} stageFor={(r) => binFor(r)?.label ?? null} byBin={{ binFor, folds }} {...over} />)

  it('one group a bin in the Board’s order, each head with its papers and what they owe, under one head for what needs you now', () => {
    draw()
    // The head names its unit and says where the rest are (the owner's pick of 2026-11-18): five papers now, one under Later.
    expect(document.querySelector('[data-lien-next-up-now-head]')!.textContent).toBe('Needs you now · 5 papers1 more under Later')
    expect(document.querySelector('[data-lien-next-up-now-later]')!.textContent).toBe('1 more under Later')
    expect(document.querySelector('[data-lien-next-up-now-total]')!.textContent).toBe('$22,800')
    const heads = Array.from(document.querySelectorAll('[data-lien-next-up-part-head]')).map((h) => h.textContent)
    expect(heads).toEqual(['To send for Master approval · 1 notice', 'Awaiting Master approval · 1 notice · waiting on Malachi', 'Ready to file · 3 affidavits'])
    expect(Array.from(document.querySelectorAll('[data-lien-next-up-bin]')).map((el) => el.getAttribute('data-lien-next-up-bin'))).toEqual(['notice:to_send', 'notice:awaiting', 'affidavit:ready'])
    expect(document.querySelector('[data-lien-next-up-bin="affidavit:ready"] [data-lien-next-up-group-total]')!.textContent).toBe('$20,700')
    // Under its bin's own head a row says the one thing to know, not the bin again, and not the day the head carries.
    const waitingRow = document.querySelector('[data-lien-next-up-row="notice:j2"]') as HTMLElement
    expect(waitingRow.querySelector('[data-lien-next-up-stage]')).toBeNull()
    expect(waitingRow.querySelector('[data-lien-next-up-line]')!.textContent).toBe('Sent for approval Oct 5')
    expect(document.querySelector('[data-lien-next-up-row="notice:j1"] [data-lien-next-up-line]')!.textContent).toBe('Notice to send')
  })

  it('the three ready affidavits are one row with one press, their jobs behind a fold with what each owes', () => {
    const onAct = vi.fn()
    draw({ onAct })
    const bin = document.querySelector('[data-lien-next-up-bin="affidavit:ready"]') as HTMLElement
    expect(bin.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(1)
    const fold = bin.querySelector('[data-lien-next-up-row="fold:affidavit:ready:file_affidavit"]') as HTMLElement
    expect(fold.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Lien affidavit')
    expect(fold.textContent).toContain('3 affidavits approved and ready to file')
    expect(fold.querySelector('[data-lien-next-up-amount]')!.textContent).toBe('$20,700')
    expect(fold.querySelector('[data-lien-next-up-run-sub]')!.textContent).toBe('One stack for the notary, then the county clerk.')
    expect(fold.querySelector('[data-lien-next-up-fold-body]')).toBeNull()
    fireEvent.click(within(fold).getByRole('button', { name: /The 3 jobs/ }))
    const body = fold.querySelector('[data-lien-next-up-fold-body]') as HTMLElement
    expect(body.textContent).toContain('1024 · ZZ Marlow, main house')
    expect(Array.from(body.querySelectorAll('[data-lien-next-up-fold-amount]')).map((el) => el.textContent)).toEqual(['$9,400', '$6,100', '$5,200'])
    fireEvent.click(within(fold).getByRole('button', { name: 'Print 3 for notarization ›' }))
    expect(onAct.mock.calls[0]![0].target).toEqual({ open: 'affidavit_pile', pile: 'ready' })
  })

  it('by what you do a computer’s row says its sentence in place of the stage’s word and the one fact, its values apart from the words (v2.9134, punch list #460)', () => {
    const why = `The notice for ${val('months', 'September 2026')} is drafted. Send it for approval.`
    const said = rows.map((r) => (r.key === 'notice:j1' ? { ...r, why } : r))
    const rowOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"]`) as HTMLElement
    const desk = draw({ byAct: true, rows: said })
    // The sentence, with its value drawn apart from its words. The stage's word and the one fact are gone from the line.
    const sentence = rowOf('notice:j1').querySelector('[data-lien-next-up-why]') as HTMLElement
    expect(sentence.textContent).toBe('The notice for September 2026 is drafted. Send it for approval.')
    expect([...sentence.querySelectorAll('[data-value="worked-out"]')].map((b) => b.textContent)).toEqual(['September 2026'])
    expect(sentence.closest('[data-lien-next-up-line]')).toBeTruthy()
    expect(rowOf('notice:j1').querySelector('[data-lien-next-up-detail]')).toBeNull()
    // The door to its steps follows the sentence as one quiet word, and a screen reader still hears the stage.
    const steps = rowOf('notice:j1').querySelector('[data-lien-next-up-stage]') as HTMLElement
    expect(steps.textContent).toBe('Steps')
    expect(steps.getAttribute('aria-label')).toBe('To send for Master approval: where this stands')
    expect(sentence.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.mouseEnter(steps)
    expect(screen.getByTestId('lien-step-card')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    // A row with no sentence reads as it did: its stage, in the Board's word.
    expect(rowOf('notice:j6').querySelector('[data-lien-next-up-why]')).toBeNull()
    expect(rowOf('notice:j6').querySelector('[data-lien-next-up-stage]')!.textContent).toBe('To send for Master approval')
    // A stack says its sentence on its second line, so its fold does not say the question again. It has no door to steps.
    const fold = rowOf('fold:affidavit:ready:file_affidavit')
    expect(fold.querySelector('[data-lien-next-up-line] [data-lien-next-up-why]')!.textContent).toMatch(/^3 affidavits /)
    expect(fold.querySelector('[data-lien-next-up-run-sub]')).toBeNull()
    expect(fold.querySelector('[data-lien-next-up-stage]')).toBeNull()
    desk.unmount()
    // A list by the Board's bins keeps the stage's word and the one fact.
    draw({ rows: said })
    expect(document.querySelector('[data-lien-next-up-why]')).toBeNull()
  })

  it('a phone’s row says the same sentence in its words column, the day in front, and keeps its two columns and one press (v2.9137, punch list #460)', () => {
    const why = `The notice for ${val('months', 'September 2026')} is drafted. Send it for approval.`
    const said = rows.map((r) => (r.key === 'notice:j1' ? { ...r, why } : r))
    const rowOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"]`) as HTMLElement
    const phone = draw({ byAct: true, isMobile: true, rows: said })
    const row = rowOf('notice:j1')
    expect(row.getAttribute('data-layout')).toBe('columns')
    const sub = row.querySelector('[data-lien-next-up-sub]') as HTMLElement
    // The day, then the sentence with its value apart from the words. The row's old words are not said twice.
    expect(sub.querySelector('[data-lien-next-up-due]')!.textContent).toBe(lienNextUpDueWords(said.find((r) => r.key === 'notice:j1')!))
    expect(sub.querySelector('[data-lien-next-up-why]')!.textContent).toBe('The notice for September 2026 is drafted. Send it for approval.')
    expect([...sub.querySelectorAll('[data-value="worked-out"]')].map((b) => b.textContent)).toEqual(['September 2026'])
    expect(sub.textContent).toBe(`${lienNextUpDueWords(said.find((r) => r.key === 'notice:j1')!)}The notice for September 2026 is drafted. Send it for approval.`)
    // The words are in the words column, and the press column still holds one press.
    expect(sub.closest('[data-lien-next-up-words]')).toBeTruthy()
    expect(row.querySelectorAll('[data-lien-next-up-act]')).toHaveLength(1)
    // A row with no sentence keeps its words, with its day after them.
    const plain = rowOf('notice:j6').querySelector('[data-lien-next-up-sub]') as HTMLElement
    expect(plain.querySelector('[data-lien-next-up-why]')).toBeNull()
    expect(plain.textContent).toContain(said.find((r) => r.key === 'notice:j6')!.sub)
    phone.unmount()
    // A phone's list by the day, drawn without the sections, reads as it did.
    draw({ isMobile: true, rows: said })
    expect(document.querySelector('[data-lien-next-up-why]')).toBeNull()
  })

  it('a phone’s row that says its sentence leaves the step’s words off, where the chip cut them to two letters (finding 892)', () => {
    const waits = row({ key: 'notice:j8', jobId: 'j8', title: '1160 · ZZ Test Elm Court', action: 'approve', button: null })
    const rowOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"]`) as HTMLElement
    // With no sentence the row says whose step it is beside the chip, as it did.
    const plain = render(<LienDeskNextUp rows={[waits]} loading={false} isMobile byAct onAct={vi.fn()} />)
    expect(rowOf('notice:j8').querySelector('[data-lien-next-up-step-words]')!.textContent).toBe('Approve · leader')
    plain.unmount()
    // With one, the sentence says it and the last line holds the chip and the money alone.
    render(<LienDeskNextUp rows={[{ ...waits, why: 'The notice waits on the leader to approve it.' }]} loading={false} isMobile byAct onAct={vi.fn()} amountFor={() => 2850} />)
    const said = rowOf('notice:j8')
    expect(said.querySelector('[data-lien-next-up-why]')!.textContent).toBe('The notice waits on the leader to approve it.')
    expect(said.querySelector('[data-lien-next-up-step-words]')).toBeNull()
    expect(said.querySelector('[data-lien-next-up-meta] [data-lien-next-up-amount]')).toBeTruthy()
  })

  it('a computer’s row of one job ends its second line with the door to the Lien window; a fold and a phone have none (v2.9131, punch list #460)', () => {
    const onAct = vi.fn()
    const onOpenLienWindow = vi.fn()
    const retainage = row({ key: 'retainage:j7', kind: 'retainage', jobId: 'j7', title: '1150 · ZZ Fir Ridge', sub: 'Retainage not on the job', dueOn: null, daysLeft: null, action: 'record_retainage', button: 'Record the retainage', target: { open: 'retainage_unrecorded', jobId: 'j7' } })
    const desk = draw({ byAct: true, rows: [...rows, retainage], onAct, onOpenLienWindow })
    const doorOf = (key: string) => document.querySelector(`[data-lien-next-up-window="${key}"]`) as HTMLButtonElement | null
    // Each row of one job has it, inside its second line, and a row that waits on someone else has it too.
    expect([...document.querySelectorAll('[data-lien-next-up-window]')].map((el) => el.getAttribute('data-lien-next-up-window')).sort()).toEqual(['notice:j1', 'notice:j2', 'notice:j6', 'retainage:j7'])
    const door = doorOf('notice:j1')!
    expect(door.textContent).toBe('Lien window ›')
    expect(door.closest('[data-lien-next-up-line]')).toBeTruthy()
    expect(door.getAttribute('aria-label')).toMatch(/^Open the Lien window for /)
    // The press opens the window on the row's own paper and does not do the row's act.
    fireEvent.click(door)
    expect(onOpenLienWindow).toHaveBeenCalledTimes(1)
    expect(onOpenLienWindow.mock.calls[0]![0]).toMatchObject({ jobId: 'j1', paper: 'notice' })
    fireEvent.click(doorOf('retainage:j7')!)
    expect(onOpenLienWindow.mock.calls[1]![0]).toMatchObject({ jobId: 'j7', paper: 'retainage' })
    expect(onAct).not.toHaveBeenCalled()
    // Three affidavits in one row stand for three jobs: no door on the fold.
    expect(document.querySelector('[data-lien-next-up-row="fold:affidavit:ready:file_affidavit"] [data-lien-next-up-window]')).toBeNull()
    desk.unmount()
    // A phone's row keeps its two columns: its door is on the job's own screen.
    const phone = draw({ byAct: true, isMobile: true, onOpenLienWindow })
    expect(document.querySelector('[data-lien-next-up-window]')).toBeNull()
    phone.unmount()
    // A list handed no opener draws none.
    draw({ byAct: true })
    expect(document.querySelector('[data-lien-next-up-window]')).toBeNull()
  })

  it('by what you do: a section an act in the order a person works, each row saying its stage, the folds and the reminder kept (punch list #460, step D)', () => {
    const onAct = vi.fn()
    const onPress = vi.fn()
    const retainage = row({ key: 'retainage:j7', kind: 'retainage', jobId: 'j7', title: '1150 · ZZ Fir Ridge', sub: 'Retainage not on the job', dueOn: null, daysLeft: null, action: 'record_retainage', button: 'Record the retainage', target: { open: 'retainage_unrecorded', jobId: 'j7' } })
    const reminder = row({ key: 'notice:j8', jobId: 'j8', title: '1160 · ZZ Dogwood', sub: 'Sent · day 10', dueOn: null, daysLeft: null, action: 'courtesy', button: 'Send the courtesy notice' })
    const closed = row({ key: 'notice:j9', jobId: 'j9', title: '1170 · ZZ Birch', sub: 'A window closed with nothing recorded', dueOn: null, daysLeft: null, action: 'note_missed', button: 'Note it' })
    draw({ byAct: true, rows: [...rows, retainage, reminder, closed], onAct, remind: { button: 'Remind Malachi of 1 paper', dead: false, onPress }, trackPress: { button: 'Print 3 for notarization ›', onPress: vi.fn() } })
    const sections = [...document.querySelectorAll('[data-lien-next-up-section]')] as HTMLElement[]
    expect(sections.map((s) => [s.getAttribute('data-lien-next-up-section'), (s.querySelector('h3') as HTMLElement).textContent, s.querySelector('[data-lien-next-up-section-sub]')!.textContent])).toEqual([
      // One row that stands for three papers (finding 739): the head counts the row, as the tab does.
      ['print', 'Print and mail · 1 stack', 'Each stack has its own press.'],
      ['send', 'Send to Malachi for approval · 2 papers', 'Drafted and not yet seen by Malachi.'],
      ['answer', 'Answer what the app found · 1 paper', 'Each paper is stopped on one question.'],
      ['close', 'Close out what passed · 1 paper', 'The day went by. Each needs a decision on the record.'],
      ['follow', 'Follow up and release · 1 paper', 'A notice mailed and still unpaid, or a paid lien whose release is owed.'],
      ['waiting', 'Waiting on someone else · 1 paper', 'Nothing for you to do. Here so nothing is out of sight.'],
    ])
    // No group is a bin, nothing waits under Later, and the head over the bins is gone.
    expect(document.querySelector('[data-lien-next-up-bin]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-later]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-now-head]')).toBeNull()
    // Three affidavits ready to file are still one row with one press, under Print and mail, and the batch door is the row's alone.
    const print = sections[0]!
    expect(print.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(1)
    expect(print.textContent).toContain('3 affidavits approved and ready to file')
    expect(print.querySelector('[data-lien-next-up-group-total]')!.textContent).toBe('$20,700')
    expect(document.querySelector('[data-lien-next-up-track-press]')).toBeNull()
    fireEvent.click(within(print).getByRole('button', { name: 'Print 3 for notarization ›' }))
    expect(onAct.mock.calls[0]![0].target).toEqual({ open: 'affidavit_pile', pile: 'ready' })
    // A row says the stage it stands in, since its section is an act: the Board's own word for the bin.
    const send = sections[1]!
    expect(send.querySelector('[data-lien-next-up-row="notice:j1"] [data-lien-next-up-stage]')!.textContent).toBe('To send for Master approval')
    // A section of one paper says it, as a bin's head did; a section of several papers leaves it to the rows.
    expect(send.querySelector('[data-lien-next-up-head-paper]')!.textContent).toBe('Monthly notices')
    expect(sections[2]!.querySelector('[data-lien-next-up-head-paper]')!.textContent).toBe('Retainage')
    // What waits on the leader is the last section, with the one press that reminds him.
    const waiting = sections[5]!
    expect(waiting.querySelector('[data-lien-next-up-row="notice:j2"]')).toBeTruthy()
    fireEvent.click(within(waiting).getByRole('button', { name: 'Remind Malachi of 1 paper' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('[data-lien-next-up-remind]')).toHaveLength(1)
    // Every row of the list is drawn once.
    expect(document.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(7)
  })

  it('the section to send for approval names the leader its own rows go to (v2.9130, finding 740)', () => {
    const head = () => document.querySelector('[data-lien-next-up-section="send"] h3')!.textContent
    // A login that can approve every paper has none waiting on anyone, so the waiting rows name nobody. The head still does.
    const named = draw({ byAct: true, waitingOn: null, sendTo: 'Sam' })
    expect(head()).toBe('Send to Sam for approval · 2 papers')
    expect(document.querySelector('[data-lien-next-up-section="send"] [data-lien-next-up-section-sub]')!.textContent).toBe('Drafted and not yet seen by Sam.')
    named.unmount()
    // Rows that go to two leaders name none, whoever the waiting rows share.
    draw({ byAct: true, sendTo: null })
    expect(head()).toBe('Send to the leader for approval · 2 papers')
  })

  it('a phone reads the same sections in its two columns (punch list #460, step E), and without the word a list keeps its days or its bins', () => {
    const remind = { button: 'Remind Malachi of 1 paper', dead: false, onPress: vi.fn() }
    const phone = draw({ byAct: true, isMobile: true, remind })
    const sections = [...document.querySelectorAll('[data-lien-next-up-section]')] as HTMLElement[]
    // A phone has no folds, so the three affidavits are three rows. Each head says its name and its rows, its soonest day and the money. One line under it says what it holds.
    expect(sections.map((s) => [s.getAttribute('data-lien-next-up-section'), s.querySelector('h3')!.textContent, s.querySelector('[data-lien-next-up-section-sub]')!.textContent, [...s.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))])).toEqual([
      ['print', 'Print and mail · 3first day Fri Oct 9$20,700', 'Each stack has its own press.', ['affidavit:j3', 'affidavit:j4', 'affidavit:j5']],
      ['send', 'Send to Malachi for approval · 2first day Fri Oct 9$1,600', 'Drafted and not yet seen by Malachi.', ['notice:j1', 'notice:j6']],
      ['waiting', 'Waiting on someone else · 1first day Fri Oct 9$1,200', 'Nothing for you to do. Here so nothing is out of sight.', ['notice:j2']],
    ])
    // No head is a day any more, so every row says its own.
    expect(document.querySelector('[data-lien-phone-group^="day:"]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-row="notice:j1"] [data-lien-next-up-sub]')!.textContent).toContain('Oct 9')
    // The rows keep the phone's two columns, and the reminder's press is under Waiting on someone else.
    expect(document.querySelector('[data-lien-next-up-row="affidavit:j3"]')!.getAttribute('data-layout')).toBe('columns')
    expect(sections[2]!.querySelector('[data-lien-next-up-remind]')!.textContent).toBe('Remind Malachi of 1 paper')
    expect(document.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(6)
    phone.unmount()
    // Without the word a phone keeps its list by the day.
    const days = draw({ isMobile: true })
    expect(document.querySelector('[data-lien-next-up-section]')).toBeNull()
    expect(document.querySelector('[data-lien-phone-group^="day:"]')).toBeTruthy()
    days.unmount()
    draw()
    expect(document.querySelector('[data-lien-next-up-section]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-bin="affidavit:ready"]')).toBeTruthy()
  })

  it('every head is one size with no capitals, and says the paper its rows are of (punch list #460, step B)', () => {
    const retainage = row({ key: 'retainage:j7', kind: 'retainage', jobId: 'j7', title: '1150 · ZZ Fir Ridge', sub: 'Retainage not on the job', action: 'record_retainage', button: 'Record the retainage', target: { open: 'retainage_unrecorded', jobId: 'j7' } })
    const reminder = row({ key: 'notice:j8', jobId: 'j8', title: '1160 · ZZ Dogwood', sub: 'Sent · day 10', action: 'courtesy', button: 'Send the courtesy notice' })
    draw({ rows: [...rows, retainage, reminder] })
    const paperOf = (sel: string) => document.querySelector(`${sel} [data-lien-next-up-head-paper]`)
    // A bin's name is shared by two papers: the head says which one this is.
    expect(paperOf('[data-lien-next-up-bin="notice:to_send"]')!.textContent).toBe('Monthly notices')
    expect(paperOf('[data-lien-next-up-bin="notice:awaiting"]')!.textContent).toBe('Monthly notices')
    expect(paperOf('[data-lien-next-up-bin="affidavit:ready"]')!.textContent).toBe('Lien affidavits')
    expect(paperOf('[data-lien-next-up-bin="affidavit:ready"]')!.getAttribute('data-lien-next-up-head-paper')).toBe('affidavit')
    // A group that names no paper: the rows with no bin, and the reminders.
    const other = [...document.querySelectorAll('[data-lien-next-up-group]')].find((g) => g.textContent!.includes('Other lien papers')) as HTMLElement
    expect(other.querySelector('[data-lien-next-up-head-paper]')!.textContent).toBe('Retainage')
    expect(paperOf('[data-lien-next-up-group="reminders"]')!.textContent).toBe('Monthly notices')
    // Later holds papers of more than one kind in this list's order of bins: its line already says which.
    expect(paperOf('[data-lien-next-up-group="coming"]')).toBeNull()
    // One type for every head: the over-head, each bin's and the groups that are not bins.
    const heads = [...document.querySelectorAll('[data-lien-next-up-now-head], [data-lien-next-up-part-head], [data-lien-next-up-group-head]')] as HTMLElement[]
    expect(heads.length).toBeGreaterThanOrEqual(6)
    for (const h of heads) expect([h.textContent, h.style.fontSize, h.style.fontWeight, h.style.textTransform, h.style.letterSpacing]).toEqual([h.textContent, '0.8125rem', '700', '', ''])
    // The head's own words are as they were.
    expect((document.querySelector('[data-lien-next-up-bin="notice:awaiting"] h4') as HTMLElement).textContent).toBe('Awaiting Master approval · 1 notice · waiting on Malachi')
  })

  it('the reminder press sits on the bin whose papers wait on the leader, and the print door is the fold’s, not a head’s', () => {
    const onPress = vi.fn()
    draw({ remind: { button: 'Remind Malachi of 1 paper', dead: false, onPress }, trackPress: { button: 'Print 3 for notarization ›', onPress: vi.fn() } })
    const waiting = document.querySelector('[data-lien-next-up-bin="notice:awaiting"]') as HTMLElement
    fireEvent.click(within(waiting).getByRole('button', { name: 'Remind Malachi of 1 paper' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('[data-lien-next-up-remind]')).toHaveLength(1)
    expect(document.querySelector('[data-lien-next-up-track-press]')).toBeNull()
  })

  it('everything due later waits under one line, folded; a press, a find or a pressed bin opens it', () => {
    const view = draw()
    const later = screen.getByRole('region', { name: 'Later' })
    expect(later.textContent).toContain('Later · 1 paper')
    expect(later.querySelector('[data-lien-next-up-later]')!.textContent).toContain('To send for Master approval, notices 1')
    expect(later.querySelector('[data-lien-next-up-row]')).toBeNull()
    fireEvent.click(within(later).getByRole('button', { name: '▸ Show the 1' }))
    expect(later.querySelector('[data-lien-next-up-row="notice:j6"]')).toBeTruthy()
    // Later holds rows of many bins, so each keeps its bin's name.
    expect(later.querySelector('[data-lien-next-up-row="notice:j6"] [data-lien-next-up-stage]')!.textContent).toBe('To send for Master approval')
    fireEvent.click(within(later).getByRole('button', { name: '▾ Hide them' }))
    expect(later.querySelector('[data-lien-next-up-row]')).toBeNull()
    view.unmount()
    draw({ byBin: { binFor, folds, narrowed: true } })
    expect(screen.getByRole('region', { name: 'Later' }).querySelector('[data-lien-next-up-row="notice:j6"]')).toBeTruthy()
    expect(document.querySelector('[data-lien-next-up-later-press]')).toBeNull()
  })

  it('a row with nothing else to say keeps its bin’s name under the bin’s head, since the name opens its card', () => {
    render(<LienDeskNextUp rows={[ready('j3', '1024 · ZZ Marlow, main house')]} loading={false} isMobile={false} onAct={vi.fn()} stageFor={(r) => binFor(r)?.label ?? null} byBin={{ binFor }} />)
    expect(document.querySelector('[data-lien-next-up-row="affidavit:j3"] [data-lien-next-up-stage]')!.textContent).toBe('Ready to file')
  })

  it('with nothing due now, Later is open: the list is never one folded line', () => {
    render(<LienDeskNextUp rows={[rows[5]!]} loading={false} isMobile={false} onAct={vi.fn()} byBin={{ binFor }} />)
    expect(document.querySelector('[data-lien-next-up-now-head]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-row="notice:j6"]')).toBeTruthy()
  })

  it('a phone keeps its list by the day, and a desk that hands over no bins keeps the list as it was', () => {
    const phone = draw({ isMobile: true })
    expect(document.querySelector('[data-lien-next-up-bin]')).toBeNull()
    expect(document.querySelectorAll('[data-lien-next-up-row^="affidavit:"]')).toHaveLength(3)
    phone.unmount()
    draw({ byBin: null })
    expect(document.querySelector('[data-lien-next-up-bin]')).toBeNull()
    expect(document.querySelector('[data-lien-next-up-row^="fold:"]')).toBeNull()
  })
})

describe('LienDeskNextUp · the chip says the paper in plain words (v2.9335, punch list #460, call 11)', () => {
  const papers: LienNextUpRow[] = [
    row({ key: 'notice:j1' }),
    row({ key: 'courtesy:j2', jobId: 'j2', title: '702 · ZZ Test Dogwood', sub: 'The reminder is due', dueOn: null, daysLeft: null, action: 'courtesy', button: 'Send the reminder' }),
    row({ key: 'affidavit:j3', kind: 'affidavit', jobId: 'j3', title: '703 · ZZ Test Oak Bend', sub: 'Affidavit to send', action: 'draft', button: null }),
    row({ key: 'retainage-unrecorded:j4', kind: 'retainage', jobId: 'j4', title: '704 · ZZ Test Fir Ridge', sub: 'Retainage not on the job', dueOn: null, daysLeft: null, action: 'record_retainage', button: 'Record the retainage' }),
    row({ key: 'retainage:j5', kind: 'retainage', jobId: 'j5', title: '705 · ZZ Test Cedar Hollow', sub: 'Retainage notice to send', action: 'draft', button: null }),
    row({ key: 'release:a6', kind: 'release', jobId: 'j6', title: '706 · ZZ Test Pine Street', sub: 'Paid · the release is owed', action: 'make_release', button: 'Make the release' }),
    row({ key: 'counsel:a7', kind: 'suit', jobId: 'j7', title: '707 · ZZ Test Maple Row', sub: 'Call counsel', action: 'call_counsel', button: null }),
  ]
  const paperOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"] [data-lien-next-up-paper]`) as HTMLElement

  it('every kind of row names its paper, on a computer and on a phone', () => {
    const said = [
      ['notice:j1', 'notice', 'Monthly notice'],
      ['courtesy:j2', 'reminder', 'Reminder on a notice'],
      ['affidavit:j3', 'affidavit', 'Lien affidavit'],
      ['retainage-unrecorded:j4', 'retainage', 'Retainage'],
      ['retainage:j5', 'retainage_notice', 'Retainage notice'],
      ['release:a6', 'release', 'Release of a lien'],
      ['counsel:a7', 'suit', 'Lien in place'],
    ] as const
    for (const isMobile of [false, true]) {
      const view = render(<LienDeskNextUp rows={papers} loading={false} isMobile={isMobile} onAct={vi.fn()} />)
      for (const [key, paper, words] of said) {
        expect(paperOf(key).getAttribute('data-lien-next-up-paper')).toBe(paper)
        expect(paperOf(key).textContent).toBe(words)
      }
      view.unmount()
    }
  })

  it('a reminder on a mailed notice wears its own tone, and a notice to send keeps the notice’s', () => {
    render(<LienDeskNextUp rows={papers} loading={false} isMobile={false} onAct={vi.fn()} />)
    expect(paperOf('courtesy:j2').style.color).toBe('var(--text-violet-700)')
    expect(paperOf('notice:j1').style.color).toBe('var(--text-blue-700)')
  })

  it('the chip that opens its paper says the same words and keeps its count of blanks', () => {
    const onOpenPaper = vi.fn()
    render(<LienDeskNextUp rows={papers} loading={false} isMobile={false} onAct={vi.fn()} onOpenPaper={onOpenPaper} gapsFor={(r) => (r.key === 'notice:j1' ? 2 : 0)} />)
    const door = screen.getByTestId('lien-next-up-paper-j1-notice')
    expect(door.textContent).toBe('Monthly notice2')
    expect(within(door).getByTestId('lien-paper-gap-count').textContent).toBe('2')
    const reminder = screen.getByTestId('lien-next-up-paper-j2-notice')
    expect(reminder.textContent).toBe('Reminder on a notice✓')
    expect(reminder.style.color).toBe('var(--text-violet-700)')
    fireEvent.click(reminder)
    expect(onOpenPaper.mock.calls[0]![0].key).toBe('courtesy:j2')
  })

  it('a phone’s row that says its sentence leaves its dots off, so the chip and the money share a line', () => {
    const why = `The notice for ${val('months', 'September 2026')} is drafted. Send it for approval.`
    const rows = [row({ why }), row({ key: 'notice:j9', jobId: 'j9', title: '709 · ZZ Test Hazel Yard' })]
    render(<LienDeskNextUp rows={rows} loading={false} isMobile byAct onAct={vi.fn()} amountFor={() => 2850} />)
    const said = document.querySelector('[data-lien-next-up-row="notice:j1"]') as HTMLElement
    const meta = said.querySelector('[data-lien-next-up-meta]') as HTMLElement
    expect(within(meta).queryByTestId('lien-step-mark')).toBeNull()
    expect(meta.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Monthly notice')
    // The money keeps to the right of whichever line it lands on.
    expect((meta.querySelector('[data-lien-next-up-amount]') as HTMLElement).style.marginLeft).toBe('auto')
    expect(meta.style.flexWrap).toBe('wrap')
    // A row with no sentence keeps its dots, as it did.
    const plain = document.querySelector('[data-lien-next-up-row="notice:j9"]') as HTMLElement
    expect(within(plain).getByTestId('lien-step-mark')).toBeTruthy()
  })

  it('a computer’s row keeps a column wide enough for the longest paper’s words', () => {
    render(<LienDeskNextUp rows={papers} loading={false} isMobile={false} onAct={vi.fn()} />)
    const drawn = document.querySelector('[data-lien-next-up-row="courtesy:j2"]') as HTMLElement
    expect(drawn.style.gridTemplateColumns.startsWith(`${LIEN_ROW_PAPER_WIDTH_PX}px `)).toBe(true)
  })
})

describe('LienDeskNextUp · Start here, above the sections (v2.9343, punch list #460, call 2)', () => {
  const today = row({ key: 'affidavit:j6', kind: 'affidavit', jobId: 'j6', title: '706 · ZZ Test Alder Court', sub: 'Filed · copies to mail', dueOn: '2026-10-05', daysLeft: 0, action: 'record_service', serveStage: 'print', button: 'Print the copies to mail', target: { open: 'affidavits', jobId: 'j6' } })
  const passed = row({ key: 'notice:j7', jobId: 'j7', title: '707 · ZZ Test Birch Street', sub: 'Late notice to send', dueOn: '2026-10-02', daysLeft: -3, action: 'draft_late', button: 'Draft it late' })
  const theirs = row({ key: 'notice:j8', jobId: 'j8', title: '708 · ZZ Test Cedar Hollow', sub: 'Awaiting approval', dueOn: '2026-10-05', daysLeft: 0, action: 'approve', button: null })
  const later = row({ key: 'notice:j9', jobId: 'j9', title: '709 · ZZ Test Hazel Yard' })
  const sectionsOf = () => [...document.querySelectorAll('[data-lien-next-up-section]')].map((s) => s.getAttribute('data-lien-next-up-section'))

  it('a computer: the band leads, ringed, with today’s row first, and no lifted row is drawn again below', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={[later, passed, theirs, today]} loading={false} isMobile={false} byAct onAct={onAct} amountFor={(r) => (r.jobId === 'j6' ? 9870 : r.jobId === 'j7' ? 1310 : 500)} />)
    expect(sectionsOf()).toEqual(['start', 'send', 'waiting'])
    const band = document.querySelector('[data-lien-next-up-section="start"]') as HTMLElement
    expect(band.getAttribute('aria-label')).toBe('Start here')
    expect(band.querySelector('h3')!.textContent).toBe('Start here · 2 papers')
    expect(band.querySelector('[data-lien-next-up-section-sub]')!.textContent).toBe('1 is due today. 1 is past the last day.')
    expect(band.querySelector('[data-lien-next-up-group-total]')!.textContent).toBe('$11,180')
    expect(band.style.border).toBe('2px solid rgb(37, 99, 235)')
    expect([...band.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['affidavit:j6', 'notice:j7'])
    // Each row once on the whole list: the band's two, the one to send and the one that waits on the leader.
    expect([...document.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['affidavit:j6', 'notice:j7', 'notice:j9', 'notice:j8'])
    // A row in the band is the row it was: its paper, its day and its own press.
    const first = band.querySelector('[data-lien-next-up-row="affidavit:j6"]') as HTMLElement
    expect(first.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Lien affidavit')
    fireEvent.click(within(first).getByRole('button', { name: 'Print the copies to mail' }))
    expect(onAct.mock.calls[0]![0].key).toBe('affidavit:j6')
    // No other section is ringed.
    expect((document.querySelector('[data-lien-next-up-section="send"]') as HTMLElement).style.border).toBe('')
  })

  it('a phone: the band is the first group, with the same rows and its one line', () => {
    render(<LienDeskNextUp rows={[later, passed, theirs, today]} loading={false} isMobile byAct onAct={vi.fn()} amountFor={() => 500} />)
    expect(sectionsOf()).toEqual(['start', 'send', 'waiting'])
    const band = document.querySelector('[data-lien-phone-group="start"]') as HTMLElement
    expect(band.querySelector('h3')!.textContent).toContain('Start here · 2')
    expect(band.querySelector('[data-lien-phone-first-day]')!.textContent).toBe('first day was Fri Oct 2')
    expect(band.querySelector('[data-lien-next-up-section-sub]')!.textContent).toBe('1 is due today. 1 is past the last day.')
    expect(band.style.borderTop).toBe('2px solid rgb(37, 99, 235)')
    expect([...band.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['affidavit:j6', 'notice:j7'])
    expect(document.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(4)
  })

  it('no band when no row this login can move is due today or past its day, and none on a list drawn without the sections', () => {
    const calm = render(<LienDeskNextUp rows={[later, theirs]} loading={false} isMobile={false} byAct onAct={vi.fn()} />)
    expect(sectionsOf()).toEqual(['send', 'waiting'])
    calm.unmount()
    render(<LienDeskNextUp rows={[later, passed, today]} loading={false} isMobile={false} onAct={vi.fn()} />)
    expect(document.querySelector('[data-lien-next-up-section="start"]')).toBeNull()
  })

  it('lifts a stack as one row: three affidavits ready to file, the first lien day among them today', () => {
    const bin = { key: 'affidavit:ready', label: 'Ready to file', kind: 'affidavit' as const, order: 10 }
    const aff = (id: string, dueOn: string, daysLeft: number) => row({ key: `affidavit:${id}`, kind: 'affidavit', jobId: id, title: `7${id} · ZZ Test ${id}`, sub: 'Approved · ready to file', dueOn, daysLeft, action: 'file_affidavit', button: 'File the affidavit', target: { open: 'affidavits', jobId: id } })
    const three = [aff('a', '2026-10-20', 15), aff('b', '2026-10-05', 0), aff('c', '2026-10-20', 15)]
    const folds = [{ bin: bin.key, action: 'file_affidavit' as const, title: (n: number) => `${n} affidavits approved and ready to file`, sub: 'One stack for the notary, then the county clerk.', button: 'Print 3 for notarization ›', target: { open: 'affidavit_pile' as const, pile: 'ready' as const } }]
    render(<LienDeskNextUp rows={[later, ...three]} loading={false} isMobile={false} byAct onAct={vi.fn()} byBin={{ binFor: (r) => (r.kind === 'affidavit' ? bin : null), folds }} />)
    const band = document.querySelector('[data-lien-next-up-section="start"]') as HTMLElement
    // The stack is one act, and its first day is today: the whole of it is where to start.
    expect(band.querySelector('h3')!.textContent).toBe('Start here · 1 stack')
    expect([...band.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['fold:affidavit:ready:file_affidavit'])
    expect(within(band).getByRole('button', { name: 'Print 3 for notarization ›' })).toBeTruthy()
    // No affidavit is drawn a second time under Print and mail.
    expect(sectionsOf()).toEqual(['start', 'send'])
    expect(document.querySelectorAll('[data-lien-next-up-row]')).toHaveLength(2)
  })
})

describe('LienDeskNextUp · a job’s open amount once (card #479, the owner’s pick: once a job)', () => {
  it('a stack of two filed liens on one job reads the job’s open amount once, on its row and on its head', () => {
    const bin = { key: 'affidavit:filed', label: 'Filed', kind: 'affidavit' as const, order: 12 }
    const lien = (key: string, dueOn: string) => row({ key, kind: 'affidavit', jobId: 'j6', title: '706 · ZZ Test Alder Court', sub: 'Filed · copies to mail', dueOn, daysLeft: 20, group: 'coming', action: 'record_service', serveStage: 'print', button: 'Print the copies to mail', target: { open: 'affidavits', jobId: 'j6' } })
    const folds = [{ bin: bin.key, action: 'record_service' as const, title: (n: number) => `${n} filed liens owe their copies`, sub: 'One stack for the mail, then each mail number.', button: 'Print 2 to mail ›', target: { open: 'serve_copies' as const } }]
    render(<LienDeskNextUp rows={[lien('affidavit:j6', '2026-10-25'), lien('affidavit:j6:second', '2026-10-28')]} loading={false} isMobile={false} byAct onAct={vi.fn()} amountFor={() => 2850} byBin={{ binFor: () => bin, folds }} />)
    const stack = document.querySelector('[data-lien-next-up-row="fold:affidavit:filed:record_service"]') as HTMLElement
    // Two liens, one debt: never $5,700.
    expect(stack.querySelector('[data-lien-next-up-amount]')!.textContent).toBe('$2,850')
    expect(document.querySelector('[data-lien-next-up-group-total]')!.textContent).toBe('$2,850')
    // The fold still lists both papers.
    fireEvent.click(stack.querySelector('[data-lien-next-up-fold]')!)
    expect(stack.querySelectorAll('[data-lien-next-up-fold-amount]')).toHaveLength(2)
  })
})

describe('LienDeskNextUp · the same rows by the day (v2.9337, punch list #460, calls 1 and 10)', () => {
  const why = `The notice for ${val('months', 'September 2026')} is drafted. Send it for approval.`
  const list: LienNextUpRow[] = [
    row({ key: 'notice:n1', jobId: 'n1', title: '711 · ZZ Test Elm Park', dueOn: '2026-12-15', daysLeft: 11, why }),
    row({ key: 'notice:n2', jobId: 'n2', title: '712 · ZZ Test Birch Street', dueOn: '2026-12-15', daysLeft: 11, action: 'approve', button: null, why: 'Sent for approval.' }),
    row({ key: 'release:r1', kind: 'release', jobId: 'r1', title: '713 · ZZ Test Pine Street', dueOn: '2026-12-04', daysLeft: 0, action: 'make_release', button: 'Make the release', why: 'The release is due today.' }),
    row({ key: 'affidavit:a1', kind: 'affidavit', jobId: 'a1', title: '714 · ZZ Test Oak Bend', dueOn: '2026-11-16', daysLeft: -18, action: 'note_missed', button: 'Choose how to close it', why: 'The lien day passed with nothing filed.' }),
    row({ key: 'courtesy:c1', jobId: 'c1', title: '715 · ZZ Test Dogwood', dueOn: null, daysLeft: null, action: 'courtesy', button: 'Send the reminder', why: 'A plain reminder is next.' }),
    row({ key: 'notice:n3', jobId: 'n3', title: '716 · ZZ Test Hazel Yard', dueOn: '2026-12-04', daysLeft: 0, action: 'approve', button: null, why: 'Sent for approval.' }),
  ]
  // The rows this login cannot move, or whose day is still ahead: no band stands above them.
  const calm = list.filter((r) => r.key !== 'release:r1' && r.key !== 'affidavit:a1')
  const heads = () => [...document.querySelectorAll('section[data-lien-next-up-day]')].map((s) => [s.getAttribute('data-lien-next-up-day'), s.getAttribute('aria-label')])
  const sections = () => [...document.querySelectorAll('section[data-lien-next-up-group]')].map((s) => s.getAttribute('data-lien-next-up-section') ?? s.getAttribute('data-lien-next-up-day'))
  const keysUnder = (day: string) => [...document.querySelectorAll(`section[data-lien-next-up-day="${day}"] [data-lien-next-up-row]`)].map((el) => el.getAttribute('data-lien-next-up-row'))
  const allKeys = () => [...document.querySelectorAll('[data-lien-next-up-row]')].map((el) => el.getAttribute('data-lien-next-up-row'))

  it('a computer reads Start here, then a section a day with the undated last, each row under exactly one head', () => {
    render(<LienDeskNextUp rows={list} loading={false} isMobile={false} byDate onAct={vi.fn()} />)
    expect(sections()).toEqual(['start', 'today', 'next', 'none'])
    expect(heads()).toEqual([['today', 'Today'], ['next', 'By Dec 15'], ['none', 'No legal day']])
    expect([...allKeys()].sort()).toEqual(list.map((r) => r.key).sort())
    // A day's rows to act on lead, and the one that waits on someone else follows under the same head.
    expect(keysUnder('next')).toEqual(['notice:n1', 'notice:n2'])
    const head = document.querySelector('section[data-lien-next-up-day="next"] [data-lien-next-up-group-head]') as HTMLElement
    expect(head.textContent).toBe('By Dec 15 · 1 paper, 1 more waits')
    expect(document.querySelector('section[data-lien-next-up-day="next"] [data-lien-next-up-section-sub]')!.textContent).toBe('The next legal day after this week.')
    // No section by what you do is drawn: the band is the only one that is not a day.
    expect([...document.querySelectorAll('[data-lien-next-up-section]')].map((s) => s.getAttribute('data-lien-next-up-section'))).toEqual(['start'])
  })

  it('the band is To do’s own (v2.9343): the rows this login can move due today or past, today’s first, ringed, and drawn under no day', () => {
    render(<LienDeskNextUp rows={list} loading={false} isMobile={false} byDate onAct={vi.fn()} amountFor={(r) => (r.jobId === 'r1' ? 900 : r.jobId === 'a1' ? 2100 : 500)} />)
    const band = document.querySelector('[data-lien-next-up-section="start"]') as HTMLElement
    expect(band.querySelector('h3')!.textContent).toBe('Start here · 2 papers')
    expect(band.querySelector('[data-lien-next-up-section-sub]')!.textContent).toBe('1 is due today. 1 is past the last day.')
    expect(band.querySelector('[data-lien-next-up-group-total]')!.textContent).toBe('$3,000')
    expect(band.style.border).toBe('2px solid rgb(37, 99, 235)')
    expect(band.getAttribute('data-lien-next-up-day')).toBeNull()
    expect([...band.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['release:r1', 'affidavit:a1'])
    // Today keeps the row that waits on someone else, and says so. The day that passed held the lifted row alone, so it has no head.
    expect(keysUnder('today')).toEqual(['notice:n3'])
    expect(document.querySelector('section[data-lien-next-up-day="today"] [data-lien-next-up-group-head]')!.textContent).toBe('Today · 1 waiting on someone else')
    expect(document.querySelector('section[data-lien-next-up-day="passed"]')).toBeNull()
    // No day is ringed.
    expect((document.querySelector('section[data-lien-next-up-day="today"]') as HTMLElement).style.border).toBe('')
  })

  it('no band when nothing this login can move is due today or past its day', () => {
    render(<LienDeskNextUp rows={calm} loading={false} isMobile={false} byDate onAct={vi.fn()} />)
    expect(document.querySelector('[data-lien-next-up-section]')).toBeNull()
    expect(heads()).toEqual([['today', 'Today'], ['next', 'By Dec 15'], ['none', 'No legal day']])
    expect(allKeys()).toHaveLength(calm.length)
  })

  it('a row keeps To do’s shape: its paper, its sentence with the value apart, and its one press', () => {
    const onAct = vi.fn()
    render(<LienDeskNextUp rows={list} loading={false} isMobile={false} byDate onAct={onAct} />)
    const drawn = document.querySelector('[data-lien-next-up-row="notice:n1"]') as HTMLElement
    expect(drawn.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Monthly notice')
    const sentence = drawn.querySelector('[data-lien-next-up-why]') as HTMLElement
    expect(sentence.textContent).toBe('The notice for September 2026 is drafted. Send it for approval.')
    expect([...sentence.querySelectorAll('[data-value="worked-out"]')].map((b) => b.textContent)).toEqual(['September 2026'])
    fireEvent.click(within(drawn).getByRole('button', { name: 'Open the notice' }))
    expect(onAct.mock.calls[0]![0].key).toBe('notice:n1')
    // A row in the band is the row it was, with its own press.
    const lifted = document.querySelector('[data-lien-next-up-section="start"] [data-lien-next-up-row="release:r1"]') as HTMLElement
    expect(lifted.querySelector('[data-lien-next-up-paper]')!.textContent).toBe('Release of a lien')
    fireEvent.click(within(lifted).getByRole('button', { name: 'Make the release' }))
    expect(onAct.mock.calls[1]![0].key).toBe('release:r1')
  })

  it('by the day wins over by what you do, so Date never draws To do’s sections', () => {
    render(<LienDeskNextUp rows={list} loading={false} isMobile={false} byAct byDate onAct={vi.fn()} />)
    expect(sections()).toEqual(['start', 'today', 'next', 'none'])
  })

  it('a phone reads the band, then the same days in its two columns, each row with its sentence and no dots', () => {
    render(<LienDeskNextUp rows={list} loading={false} isMobile byDate onAct={vi.fn()} amountFor={() => 1200} />)
    expect([...document.querySelectorAll('[data-lien-phone-group]')].map((s) => s.getAttribute('data-lien-phone-group'))).toEqual(['start', 'date:today', 'date:next', 'date:none'])
    const band = document.querySelector('[data-lien-phone-group="start"]') as HTMLElement
    expect(band.querySelector('h3')!.textContent).toContain('Start here · 2')
    expect(band.style.borderTop).toBe('2px solid rgb(37, 99, 235)')
    expect([...band.querySelectorAll('[data-lien-next-up-row]')].map((r) => r.getAttribute('data-lien-next-up-row'))).toEqual(['release:r1', 'affidavit:a1'])
    expect(keysUnder('next')).toEqual(['notice:n1', 'notice:n2'])
    const drawn = document.querySelector('[data-lien-next-up-row="notice:n1"]') as HTMLElement
    expect(drawn.getAttribute('data-layout')).toBe('columns')
    expect(drawn.querySelector('[data-lien-next-up-why]')!.textContent).toBe('The notice for September 2026 is drafted. Send it for approval.')
    expect(within(drawn).queryByTestId('lien-step-mark')).toBeNull()
    // A row that waits on someone else says its sentence and leaves the step's words off (finding 892).
    const waits = document.querySelector('[data-lien-next-up-row="notice:n2"]') as HTMLElement
    expect(waits.querySelector('[data-lien-next-up-why]')!.textContent).toBe('Sent for approval.')
    expect(waits.querySelector('[data-lien-next-up-step-words]')).toBeNull()
    expect(allKeys()).toHaveLength(list.length)
  })
})

describe('LienDeskNextUp · no dots on a computer’s row that says its sentence (v2.9346, punch list #460, call 8)', () => {
  const why = `The retainage notice is drafted and every check passes. Send it for approval.`
  const said = row({ key: 'retainage:j5', kind: 'retainage', jobId: 'j5', title: '9005 · ZZ Test Cedar Hollow', sub: 'Retainage notice to send', why })
  const plain = row({ key: 'notice:j9', jobId: 'j9', title: '9009 · ZZ Test Hazel Yard' })
  const rowOf = (key: string) => document.querySelector(`[data-lien-next-up-row="${key}"]`) as HTMLElement

  it('a row with no bin reads its sentence then Steps, which opens the card its dots opened', () => {
    render(<LienDeskNextUp rows={[said, plain]} loading={false} isMobile={false} byAct onAct={vi.fn()} />)
    const drawn = rowOf('retainage:j5')
    expect(within(drawn).queryByTestId('lien-step-mark')).toBeNull()
    const sentence = drawn.querySelector('[data-lien-next-up-why]') as HTMLElement
    const steps = drawn.querySelector('[data-lien-next-up-stage]') as HTMLElement
    expect(steps.textContent).toBe('Steps')
    // With no bin to name, a screen reader hears the paper.
    expect(steps.getAttribute('aria-label')).toBe('Retainage notice: where this stands')
    expect(sentence.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.mouseEnter(steps)
    expect(screen.getByTestId('lien-step-card')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    // A row with no sentence keeps its dots: they are all it has to say its step.
    expect(within(rowOf('notice:j9')).getByTestId('lien-step-mark')).toBeTruthy()
    expect(rowOf('notice:j9').querySelector('[data-lien-next-up-stage]')).toBeNull()
  })

  it('a stack of printed notices reads Steps too, and a fold of papers still has none', () => {
    const run = row({ key: 'run:printed', jobId: null, gcId: null, title: '6 notices printed', sub: 'Printed, not mailed', action: 'record_mailing', button: 'Enter 6 mail numbers', target: { open: 'run', gcId: null }, why: `${val('count', '6 notices')} are printed and no mail number is on record.`, jobs: [{ jobId: 'j8', title: '9008 · ZZ Test Garnet Lane', dueOn: '2026-10-09' }, { jobId: 'j9', title: '9009 · ZZ Test Hazel Yard', dueOn: '2026-10-09' }] })
    render(<LienDeskNextUp rows={[run]} loading={false} isMobile={false} byAct onAct={vi.fn()} />)
    const drawn = rowOf('run:printed')
    expect(within(drawn).queryByTestId('lien-step-mark')).toBeNull()
    expect(drawn.querySelector('[data-lien-next-up-stage]')!.textContent).toBe('Steps')
  })
})
