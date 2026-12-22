// @vitest-environment jsdom
/**
 * Render-smoke tests for the Send to strip (v2.9861): a GC and each of its versions hold the name and
 * its facts in one wrapping line, which `BidVersionPicker.css` lays out, so nothing here may pin a fact
 * to a line of its own. Every name is made up.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import type { BidVersion } from '../../lib/bids/bidPricingEngineTypes'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../hooks/useUserDisplayNames', () => ({ useUserDisplayNames: () => ({}) }))

import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import { BidVersionPicker } from './BidVersionPicker'

installDomShims()

const version = (id: string, name: string, over: Partial<BidVersion> = {}): BidVersion =>
  ({ id, bid_id: 'b1', name, customer_id: null, include_in_submission: true, is_alternate: false, locked_by: null, locked_at: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', ...over }) as BidVersion

const LONG = 'Value engineered with PEX in lieu of copper, second pass'

function draw(versions: BidVersion[]) {
  return renderWithProviders(
    <BidVersionPicker bidId="b1" bidVersions={versions} selectedBidVersionId={versions[0]?.id ?? null} currentPricingId={null} fallbackPricingSourceId={null} onSwitch={vi.fn()} reloadVersions={vi.fn(async () => {})} bidGcName="Northgate Builders" onOpenMap={vi.fn()} />,
  )
}

describe('BidVersionPicker — the Send to strip on one line', () => {
  it('a version reads its name and its facts in one group, the whole name on hover', () => {
    const { container } = draw([version('v1', 'To Plans'), version('v2', LONG, { is_alternate: true })])
    const names = [...container.querySelectorAll('.bvp-chip .bvp-name')]
    expect(names.map((n) => n.textContent)).toEqual(['To Plans', LONG])
    expect(names[1]!.getAttribute('title')).toBe(LONG)
    const chip = names[1]!.closest('.bvp-chip')!
    expect(chip.textContent).toContain('in letter ✓ · alternate')
    // The stylesheet lays the facts out, so no fact carries a line of its own in its style.
    for (const fact of chip.querySelectorAll('.bvp-facts > *')) expect((fact as HTMLElement).style.display).toBe('')
  })

  it('the GC reads its name and whether it was sent, without a count of the versions beside it', () => {
    const { container } = draw([version('v1', 'To Plans'), version('v2', 'VE')])
    const gc = container.querySelector('.bvp-group > .bvp-facts')!
    expect(gc.textContent).toBe('Northgate Buildersnot sent')
    expect(container.querySelector('[data-tour="send-to"]')!.textContent).not.toMatch(/\d versions/)
    for (const fact of gc.children) expect((fact as HTMLElement).style.display).toBe('')
  })

  it('Add GC reads on one line and every press of the strip is still there', () => {
    const { container } = draw([version('v1', 'To Plans')])
    const add = screen.getByTitle('Send this bid to another GC — a packet that starts as a copy')
    expect(add.textContent).toBe('＋Add GC')
    expect(add.querySelector('br')).toBeNull()
    expect(screen.getByText('+ version')).toBeTruthy()
    expect(screen.getByText('Versions')).toBeTruthy()
    expect(screen.getByTitle('Rename / delete version')).toBeTruthy()
    expect(container.querySelector('.bvp-group')!.className).toBe('bvp-group')
  })

  it('a packet with more than five versions wraps inside its border at every width', () => {
    const { container } = draw(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => version(k, `Version ${k}`)))
    expect(container.querySelector('.bvp-group')!.className).toBe('bvp-group bvp-group--many')
  })

  it('the stylesheet keeps the stack at a phone’s width and holds one row on a wide screen', () => {
    const css = readFileSync(join(process.cwd(), 'src/components/bids/BidVersionPicker.css'), 'utf8')
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'))
    expect(phone).toContain('.bvp-facts > * { display: block; }')
    const wide = css.slice(css.indexOf('@media (min-width: 641px)'), css.indexOf('@media (max-width: 640px)'))
    expect(wide).toContain('.bvp-group:not(.bvp-group--many) { flex-wrap: nowrap; }')
    expect(wide).toContain('flex: 1 1 min-content;')
  })
})
