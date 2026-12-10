// @vitest-environment jsdom
/**
 * The customer's page, a change order to sign (punch list #507, PR 3a): one that holds work says that work waits on
 * their signature, with its planned day when there is one. One that holds nothing says nothing more than before.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { installDomShims } from '../../test/renderSmokeMocks'
import { formatPortalDate, parsePortalGcJob, type PortalGcChangeOrder } from '../../lib/portal/portalPayload'
import { ChangeOrderRow } from './PortalGcForms'

installDomShims()
afterEach(cleanup)

const co = (more: Partial<PortalGcChangeOrder> = {}): PortalGcChangeOrder => ({ id: 'co-3', number: 3, description: 'Two added hose bibs', price: 1200, days: 2, sentOn: '2026-12-07', ...more })
const usd = (n: number) => `USD ${n.toFixed(2)}`
const waits = () => screen.queryByTestId('portal-gc-co-waits-3')

describe('the customer’s change order: the work that waits on them (punch list #507, PR 3a)', () => {
  it('says work waits on their signature and its planned day', () => {
    render(<ChangeOrderRow token="t" co={co({ waits: { plannedOn: '2026-12-14' } })} formatUsd={usd} />)
    expect(waits()?.textContent).toBe(`Work waits on your signature. It is planned to start ${formatPortalDate('2026-12-14')}.`)
  })

  it('says it with no day when the work is not on the schedule', () => {
    render(<ChangeOrderRow token="t" co={co({ waits: { plannedOn: null } })} formatUsd={usd} />)
    expect(waits()?.textContent).toBe('Work waits on your signature.')
  })

  it('says nothing more for one that holds no work', () => {
    render(<ChangeOrderRow token="t" co={co()} formatUsd={usd} />)
    expect(waits()).toBeNull()
  })

  it('keeps the hold through the page’s parser, whole or not at all', () => {
    const job = (waitsRaw: unknown) =>
      parsePortalGcJob({
        projectId: 'p1',
        name: 'Shell',
        changeOrders: [{ id: 'co-3', number: 3, description: 'x', price: 1, days: 0, sentOn: '2026-12-07', ...(waitsRaw === undefined ? {} : { waits: waitsRaw }) }],
        canAccept: false,
        accepted: null,
      })
    expect(job({ plannedOn: '2026-12-14' })?.changeOrders[0]?.waits).toEqual({ plannedOn: '2026-12-14' })
    expect(job({ plannedOn: 'soon', line: 'l-trim' })?.changeOrders[0]?.waits).toEqual({ plannedOn: null })
    expect(job(undefined)?.changeOrders[0]).not.toHaveProperty('waits')
    expect(job('yes')?.changeOrders[0]).not.toHaveProperty('waits')
  })
})
