// @vitest-environment jsdom
/**
 * The trade's portal, the look-ahead (punch list #507, PR 3a): a line an unsigned change order holds says so in plain
 * words, in the page's language, with the added work and no dollar figure. A line nothing holds says nothing.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { installDomShims } from '../../test/renderSmokeMocks'
import type { PortalLang } from '../../lib/gc/portalI18n'
import type { WorkLookItem, WorkLookWeek } from '../../../supabase/functions/_shared/gcTradePortalSchedule'
import { PortalLangContext } from './gcTradePortalLang'
import { PortalPressContext, type PortalPress } from './gcTradePortalPress'
import { GcTradePortalLookAhead } from './GcTradePortalLookAhead'

installDomShims()
afterEach(cleanup)

const item = (lineId: string, work: string, hold?: WorkLookItem['hold']): WorkLookItem => ({
  lineId,
  packageId: 'k1',
  trade: 'Plumbing',
  work,
  start: '2026-12-14',
  finish: '2026-12-16',
  mark: null,
  state: 'unmarked',
  canMark: false,
  ...(hold === undefined ? {} : { hold }),
})

function draw(lang: PortalLang, items: WorkLookItem[]) {
  const weeks: WorkLookWeek[] = [{ weekOf: '2026-12-14', when: 'next', items }]
  const press: PortalPress = { send: async () => null, upload: async () => ({ problem: null, file: null }), openPaper: async () => null, lateWaiting: async () => [], preview: false }
  render(
    <PortalLangContext.Provider value={lang}>
      <PortalPressContext.Provider value={press}>
        <GcTradePortalLookAhead weeks={weeks} crew={[]} />
      </PortalPressContext.Provider>
    </PortalLangContext.Provider>,
  )
}
const holdOf = (lineId: string) => document.querySelector(`[data-portal-look-hold="${lineId}"]`)

describe('the trade’s look-ahead: work an unsigned change order holds (punch list #507, PR 3a)', () => {
  it('says what a held line waits on and the plain order, with no dollar figure', () => {
    draw('en', [item('l1', 'Trim', { status: 'sent', description: 'Two added hose bibs' }), item('l2', 'Top out', { status: 'draft', description: 'Move the cleanout' })])
    expect(holdOf('l1')?.textContent).toBe("Waits on the customer's signature: Two added hose bibs. Do not start the added work.")
    expect(holdOf('l2')?.textContent).toBe('Waits on a change order we have not sent yet: Move the cleanout. Do not start the added work.')
    expect(document.body.textContent).not.toMatch(/\$/)
  })

  it('says it in Spanish on a Spanish page', () => {
    draw('es', [item('l1', 'Trim', { status: 'sent', description: 'Two added hose bibs' })])
    expect(holdOf('l1')?.textContent).toBe('Espera la firma del cliente: Two added hose bibs. No empiece el trabajo agregado.')
  })

  it('says nothing for a line nothing holds, or on an answer from before the holds', () => {
    draw('en', [item('l1', 'Trim', null), item('l2', 'Top out')])
    expect(document.querySelector('[data-portal-look-hold]')).toBeNull()
  })
})
