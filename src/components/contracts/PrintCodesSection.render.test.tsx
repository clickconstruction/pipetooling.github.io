// @vitest-environment jsdom
/**
 * Printed signing codes on a site (punch list #458, step 8): the list of the ones that still work with End, and the
 * press that makes one. Drawn for the four roles that send a paper. Every name and address here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { PaperSite } from '../../lib/addresses/paperSite'
import type { PrintCodeRow } from '../../lib/contracts/printCode'
import type { PrintCodesRead } from '../../lib/contracts/printCodeIo'

const seen = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }))

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => {
  const m = await import('../../test/renderSmokeMocks')
  return m.useAuthModuleMock({ role: 'master_technician', user: { id: 'u-sam' }, profileName: 'Sam Rivers' })
})
// The window has its own test. Here it is a stand-in that says what it was handed.
vi.mock('./PrintCodeWindow', () => ({
  default: (props: Record<string, unknown> & { onClose: () => void; onMade?: () => void }) => {
    seen.props.push(props)
    return (
      <div role="dialog" aria-label="Code to print">
        <button type="button" onClick={() => props.onMade?.()}>
          Make in the stand-in
        </button>
        <button type="button" onClick={props.onClose}>
          Close the stand-in
        </button>
      </div>
    )
  },
}))

// The window that finds a site has its own tests. Here it offers one address, no site, and a way out.
vi.mock('../documents/PaperSitePicker', () => ({
  PaperSitePicker: (props: { title?: string; lead?: string; none?: { label: string }; onPick: (site: unknown) => void; onClose: () => void }) => (
    <div role="dialog" aria-label={props.title}>
      <p>{props.lead}</p>
      <button type="button" onClick={() => props.onPick({ kind: 'address', key: '9 elm st sampleton tx', address: '9 Elm St, Sampleton, TX' })}>
        9 Elm St, Sampleton, TX
      </button>
      <button type="button" onClick={() => props.onPick(null)}>
        {props.none?.label}
      </button>
      <button type="button" onClick={props.onClose}>
        Close the picker
      </button>
    </div>
  ),
}))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { PrintCodesSection, type PrintCodesSectionIo } from './PrintCodesSection'
import { JOB_CODE_NO_ADDRESS } from '../../lib/contracts/signingCodeWindow'

const SITE: PaperSite = { kind: 'address', key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }
const FAR = '2099-01-01T05:59:59.999Z'
const code = (over: Partial<PrintCodeRow> & { id: string }): PrintCodeRow => ({ kind: 'print', shown_by: 'u-sam', book_document_id: 'b-secrecy', created_at: '2026-11-30T20:00:00Z', ends_at: FAR, ended_at: null, paper_cap: 25, papers_made: 3, site_development_id: null, site_address_key: SITE.kind === 'address' ? SITE.key : null, site_address: '118 Old Quarry Trl, Sampleton, TX', ...over })

const world = { rows: [] as PrintCodeRow[], reads: 0, ended: [] as string[], failEnd: null as string | null, failRead: false }
const read = async (): Promise<PrintCodesRead> => {
  world.reads += 1
  if (world.failRead) throw new Error('The codes did not read.')
  return {
    rows: world.rows,
    papers: new Map([['b-secrecy', 'Site secrecy agreement']]),
    people: new Map([
      ['u-sam', 'Sam Rivers'],
      ['u-lena', 'Lena Park'],
    ]),
    developments: new Map(),
  }
}
const io: PrintCodesSectionIo = {
  read,
  end: async (codeId) => {
    if (world.failEnd) throw new Error(world.failEnd)
    world.ended.push(codeId)
    world.rows = world.rows.filter((r) => r.id !== codeId)
  },
}

beforeEach(() => {
  seen.props = []
  Object.assign(world, { rows: [], reads: 0, ended: [], failEnd: null, failRead: false })
})

describe('PrintCodesSection', () => {
  it('is drawn for the four roles that send a paper, and for nobody else, and reads nothing for them', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      const view = renderWithProviders(<PrintCodesSection role={role} site={SITE} io={io} />)
      expect(screen.getByRole('button', { name: 'Make a code to print' }), role).toBeTruthy()
      view.unmount()
    }
    const readsForStaff = world.reads
    for (const role of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers', null]) {
      const view = renderWithProviders(<PrintCodesSection role={role} site={SITE} io={io} />)
      expect(screen.queryByRole('button', { name: 'Make a code to print' }), String(role)).toBeNull()
      view.unmount()
    }
    expect(world.reads).toBe(readsForStaff)
  })

  it('says what a printed code is, and draws no list while the site has none', async () => {
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} testId="job-print-codes" />)
    const section = screen.getByTestId('job-print-codes')
    expect(section.textContent).toContain('Printed signing codes')
    expect(section.textContent).toContain('A code to print and hang up.')
    await waitFor(() => expect(world.reads).toBe(1))
    expect(screen.queryByTestId('job-print-codes-list')).toBeNull()
    expect(section.textContent).not.toMatch(/\bNo\b/)
  })

  it('lists this site’s codes that still work, each with its day, its count and its maker', async () => {
    world.rows = [code({ id: 'mine' }), code({ id: 'hers', shown_by: 'u-lena', ends_at: '2098-01-01T05:59:59.999Z' }), code({ id: 'elsewhere', site_address_key: '9 elm st sampleton tx', site_address: '9 Elm St, Sampleton, TX' }), code({ id: 'ended', ended_at: '2026-12-01T00:00:00Z' })]
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} />)
    const lines = await screen.findAllByTestId('print-code-line')
    expect(lines).toHaveLength(2)
    expect(lines[0]!.textContent).toContain('Site secrecy agreement')
    expect(lines[0]!.textContent).toContain('Works through Dec 31, 2097. 3 of 25 papers made. Made by Lena Park.')
    // Any of the four roles may end any printed code (call 28): another person's line has the press too.
    expect(lines[0]!.textContent).not.toContain('can end this code')
    expect(within(lines[0]!).getByRole('button', { name: 'End the printed code for Site secrecy agreement' })).toBeTruthy()
    expect(lines[1]!.textContent).toContain('Made by you.')
    expect(within(lines[1]!).getByRole('button', { name: 'End the printed code for Site secrecy agreement' })).toBeTruthy()
  })

  it('ends a code after a confirm that names the act, and reads the list again', async () => {
    world.rows = [code({ id: 'mine' })]
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'End the printed code for Site secrecy agreement' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain('End the printed code: Site secrecy agreement')
    expect(confirm.textContent).toContain('keeps their own signing link')
    expect(world.ended).toEqual([])
    fireEvent.click(within(confirm).getByRole('button', { name: 'End the code' }))
    await waitFor(() => expect(world.ended).toEqual(['mine']))
    await waitFor(() => expect(screen.queryAllByTestId('print-code-line')).toHaveLength(0))
    expect(screen.getByTestId('print-codes-said').textContent).toBe('Ended. Take its sheets down.')
  })

  it('says why when a code could not be ended, and keeps its line', async () => {
    world.rows = [code({ id: 'mine' })]
    world.failEnd = 'Unauthorized'
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'End the printed code for Site secrecy agreement' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'End the code' }))
    await waitFor(() => expect(screen.getByTestId('print-codes-said').textContent).toBe('Unauthorized'))
    expect(screen.getAllByTestId('print-code-line')).toHaveLength(1)
  })

  it('marks a code that has made every paper it may', async () => {
    world.rows = [code({ id: 'full', papers_made: 25 })]
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} />)
    const line = await screen.findByTestId('print-code-line')
    expect(line.textContent).toContain('Full')
    expect(line.textContent).toContain('It has made every paper it may.')
  })

  it('opens the window on its site with the maker’s name and the count, and reads again once a code is made', async () => {
    world.rows = [code({ id: 'mine' })]
    const onOpenChange = vi.fn()
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} zIndex={1100} onOpenChange={onOpenChange} />)
    await screen.findByTestId('print-code-line')
    fireEvent.click(screen.getByRole('button', { name: 'Make a code to print' }))
    expect(await screen.findByRole('dialog', { name: 'Code to print' })).toBeTruthy()
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    expect(seen.props[0]).toMatchObject({ site: SITE, userId: 'u-sam', userName: 'Sam Rivers', already: 1, zIndex: 1100 })
    const before = world.reads
    fireEvent.click(screen.getByRole('button', { name: 'Make in the stand-in' }))
    await waitFor(() => expect(world.reads).toBe(before + 1))
    fireEvent.click(screen.getByRole('button', { name: 'Close the stand-in' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('stands dead with its reason on a job with no address, reads no list and opens nothing', () => {
    renderWithProviders(<PrintCodesSection role="master_technician" site={null} dead={JOB_CODE_NO_ADDRESS} io={io} testId="job-print-codes" />)
    const press = screen.getByRole('button', { name: 'Make a code to print' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    expect(screen.getByTestId('job-print-codes-dead').textContent).toBe(JOB_CODE_NO_ADDRESS)
    fireEvent.click(press)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(world.reads).toBe(0)
  })

  it('says why when the codes do not read, and still offers the press', async () => {
    world.failRead = true
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} testId="job-print-codes" />)
    await waitFor(() => expect(screen.getByTestId('job-print-codes').textContent).toContain('The codes did not read.'))
    expect(screen.getByRole('button', { name: 'Make a code to print' })).toBeTruthy()
  })

  it('stands 44 px tall', () => {
    renderWithProviders(<PrintCodesSection role="master_technician" site={SITE} io={io} />)
    expect(Number.parseFloat((screen.getByRole('button', { name: 'Make a code to print' }) as HTMLElement).style.minHeight)).toBeGreaterThanOrEqual(44)
  })
  it('on a page with no site, lists every site’s codes, each naming its site', async () => {
    world.rows = [code({ id: 'here' }), code({ id: 'elsewhere', site_address_key: '9 elm st sampleton tx', site_address: '9 Elm St, Sampleton, TX', ends_at: '2098-01-01T05:59:59.999Z' })]
    renderWithProviders(<PrintCodesSection role="assistant" site={null} askSite everySite io={io} testId="agreements-print-codes" />)
    const lines = await screen.findAllByTestId('print-code-line')
    expect(lines).toHaveLength(2)
    expect(lines[0]!.textContent).toContain('9 Elm St, Sampleton, TX')
    expect(lines[1]!.textContent).toContain('118 Old Quarry Trl, Sampleton, TX')
    expect(within(lines[0]!).getByRole('button', { name: 'End the printed code for Site secrecy agreement' })).toBeTruthy()
  })

  it('on a page with no site, asks which site first, and hands the window that site and how many codes it has', async () => {
    world.rows = [code({ id: 'here' }), code({ id: 'elsewhere', site_address_key: '9 elm st sampleton tx', site_address: '9 Elm St, Sampleton, TX' })]
    const opened: boolean[] = []
    renderWithProviders(<PrintCodesSection role="assistant" site={null} askSite everySite io={io} onOpenChange={(open) => opened.push(open)} />)
    await screen.findAllByTestId('print-code-line')
    fireEvent.click(screen.getByRole('button', { name: 'Make a code to print' }))
    const picker = screen.getByRole('dialog', { name: 'Which site is the code for?' })
    expect(screen.queryByRole('dialog', { name: 'Code to print' })).toBeNull()
    fireEvent.click(within(picker).getByRole('button', { name: '9 Elm St, Sampleton, TX' }))
    await screen.findByRole('dialog', { name: 'Code to print' })
    expect(screen.queryByRole('dialog', { name: 'Which site is the code for?' })).toBeNull()
    const handed = seen.props[seen.props.length - 1]!
    expect(handed.site).toEqual({ kind: 'address', key: '9 elm st sampleton tx', address: '9 Elm St, Sampleton, TX' })
    expect(handed.already).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close the stand-in' }))
    expect(opened).toEqual([true, false])
  })

  it('on a page with no site, closing the picker opens no window and makes nothing', async () => {
    renderWithProviders(<PrintCodesSection role="assistant" site={null} askSite everySite io={io} />)
    fireEvent.click(screen.getByRole('button', { name: 'Make a code to print' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Which site is the code for?' })).getByRole('button', { name: 'Close the picker' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(seen.props).toHaveLength(0)
  })

  it('ends a code someone else made, after a confirm that names its maker', async () => {
    world.rows = [code({ id: 'hers', shown_by: 'u-lena' })]
    renderWithProviders(<PrintCodesSection role="controller" site={SITE} io={io} />)
    const line = await screen.findByTestId('print-code-line')
    fireEvent.click(within(line).getByRole('button', { name: 'End the printed code for Site secrecy agreement' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain('Lena Park made this code.')
    fireEvent.click(within(confirm).getByRole('button', { name: 'End the code' }))
    await waitFor(() => expect(world.ended).toEqual(['hers']))
    await waitFor(() => expect(screen.queryByTestId('print-code-line')).toBeNull())
  })
})
