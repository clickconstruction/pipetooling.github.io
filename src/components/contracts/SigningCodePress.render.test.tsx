// @vitest-environment jsdom
/**
 * The door to Show a signing code (punch list #458, step 6): drawn for the four roles that send a paper, dead with its
 * reason where it cannot work, and it opens the window on the site it was handed. Every address here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { PaperSite } from '../../lib/addresses/paperSite'

const seen = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }))

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => {
  const m = await import('../../test/renderSmokeMocks')
  return m.useAuthModuleMock({ role: 'master_technician', user: { id: 'leader-1' } })
})
// The window has its own test. Here it is a stand-in that says what it was handed.
vi.mock('./SigningCodeWindow', () => ({
  default: (props: Record<string, unknown> & { onClose: () => void }) => {
    seen.props.push(props)
    return (
      <div role="dialog" aria-label="Signing code">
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
      <button type="button" onClick={() => props.onPick({ kind: 'address', key: '9 mill rd sampleton tx', address: '9 Mill Rd, Sampleton, TX' })}>
        9 Mill Rd, Sampleton, TX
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
import { SigningCodePress } from './SigningCodePress'
import { JOB_CODE_NO_ADDRESS } from '../../lib/contracts/signingCodeWindow'

const SITE: PaperSite = { kind: 'address', key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }

beforeEach(() => {
  seen.props = []
})

describe('SigningCodePress', () => {
  it('is drawn for the four roles that send a paper, and for nobody else', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      const view = renderWithProviders(<SigningCodePress role={role} site={SITE} />)
      expect(screen.getByRole('button', { name: 'Show a signing code' }), role).toBeTruthy()
      view.unmount()
    }
    for (const role of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers', null]) {
      const view = renderWithProviders(<SigningCodePress role={role} site={SITE} />)
      expect(screen.queryByRole('button', { name: 'Show a signing code' }), String(role)).toBeNull()
      view.unmount()
    }
  })

  it('opens the window on the site it was handed, and tells the page under it', async () => {
    const onOpenChange = vi.fn()
    renderWithProviders(<SigningCodePress role="master_technician" site={SITE} zIndex={1100} onOpenChange={onOpenChange} testId="job-signing-code" />)
    expect(screen.getByTestId('job-signing-code').textContent).toContain('One code for everyone at the table.')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show a signing code' }))
    expect(await screen.findByRole('dialog', { name: 'Signing code' })).toBeTruthy()
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    expect(seen.props[0]).toMatchObject({ site: SITE, role: 'master_technician', userId: 'leader-1', zIndex: 1100 })
    fireEvent.click(screen.getByRole('button', { name: 'Close the stand-in' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('stands dead with its reason on a job with no address, and opens nothing', () => {
    renderWithProviders(<SigningCodePress role="master_technician" site={null} dead={JOB_CODE_NO_ADDRESS} testId="job-signing-code" />)
    const press = screen.getByRole('button', { name: 'Show a signing code' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    expect(screen.getByTestId('job-signing-code-dead').textContent).toBe(JOB_CODE_NO_ADDRESS)
    fireEvent.click(press)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks which site first on a page that holds none, then shows the code for the site picked', async () => {
    const onOpenChange = vi.fn()
    renderWithProviders(<SigningCodePress role="assistant" site={null} askSite bare testId="agreements-signing-code" onOpenChange={onOpenChange} />)
    // On a bar the press stands alone: no heading and no lead.
    expect(screen.queryByText('One code for everyone at the table.', { exact: false })).toBeNull()
    fireEvent.click(screen.getByTestId('agreements-signing-code'))
    const picker = await screen.findByRole('dialog', { name: 'Which site is the code for?' })
    expect(picker.textContent).toContain('Pick the address the papers name. The signer never reads it.')
    expect(seen.props).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: '9 Mill Rd, Sampleton, TX' }))
    expect(await screen.findByRole('dialog', { name: 'Signing code' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Which site is the code for?' })).toBeNull()
    expect(seen.props[0]).toMatchObject({ site: { kind: 'address', key: '9 mill rd sampleton tx', address: '9 Mill Rd, Sampleton, TX' } })
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
  })

  it('shows a code that names no site when that is the pick, and nothing when the picker is closed', async () => {
    const onOpenChange = vi.fn()
    renderWithProviders(<SigningCodePress role="assistant" site={null} askSite bare testId="agreements-signing-code" onOpenChange={onOpenChange} />)
    fireEvent.click(screen.getByTestId('agreements-signing-code'))
    fireEvent.click(await screen.findByRole('button', { name: 'Close the picker' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(seen.props).toEqual([])
    fireEvent.click(screen.getByTestId('agreements-signing-code'))
    fireEvent.click(await screen.findByRole('button', { name: 'It is not for a site' }))
    expect(await screen.findByRole('dialog', { name: 'Signing code' })).toBeTruthy()
    expect(seen.props[0]?.site).toBeNull()
  })

  it('draws its press as the shared icon press when asked, and keeps its name, its hook and its window (v2.9296)', async () => {
    const view = renderWithProviders(<SigningCodePress role="assistant" site={null} askSite bare iconPress="bar" testId="agreements-signing-code" />)
    const press = screen.getByRole('button', { name: 'Show a signing code' })
    expect(press).toBe(screen.getByTestId('agreements-signing-code'))
    expect(press.className).toBe('iconPress')
    expect(press.getAttribute('data-size')).toBe('bar')
    // The name hangs under the icon on hover and on keyboard focus, and the drawing says nothing of its own.
    expect(press.querySelector('.iconPressTip')!.textContent).toBe('Show a signing code')
    expect(press.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(press.hasAttribute('title')).toBe(false)
    fireEvent.click(press)
    expect(await screen.findByRole('dialog', { name: 'Which site is the code for?' })).toBeTruthy()
    view.unmount()
    // Dead, the icon says why under its name, and a screen reader reads the reason as its description.
    renderWithProviders(<SigningCodePress role="assistant" site={null} dead={JOB_CODE_NO_ADDRESS} bare iconPress="bar" testId="agreements-signing-code" />)
    const dead = screen.getByRole('button', { name: 'Show a signing code' }) as HTMLButtonElement
    expect(dead.disabled).toBe(true)
    expect(document.getElementById(dead.getAttribute('aria-describedby')!)!.textContent).toBe(JOB_CODE_NO_ADDRESS)
  })

  it('stands 44 px tall', () => {
    renderWithProviders(<SigningCodePress role="master_technician" site={SITE} />)
    expect(Number.parseFloat((screen.getByRole('button', { name: 'Show a signing code' }) as HTMLElement).style.minHeight)).toBeGreaterThanOrEqual(44)
  })
})
