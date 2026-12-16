// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { answerBook } from '../../lib/research/builderAnswers'
import type { ContactLine } from '../../lib/research/builderPeople'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import type { ResearchPermitRow } from '../../lib/research/permitResearch'
import { forgetPeopleForSearch } from '../../lib/research/personSearchIo'

/**
 * A company's profile: *Also files for 2 other companies* under a person who files its permits (punch list
 * #465, step 4). Mounted through Builders, so the link, the address and the person's page are held together.
 * Every name here is made up.
 */
const research = vi.hoisted(() => ({ loadBuilders: vi.fn(), loadBuildersOf: vi.fn(), loadBuilderContacts: vi.fn(), loadPermitsOfBuilder: vi.fn(), loadBuilderStanding: vi.fn(), markBuilder: vi.fn(), saveBuilder: vi.fn(), pullPermitsBack: vi.fn(), loadRecordsStart: vi.fn() }))
const siteIo = vi.hoisted(() => ({ loadAllNameAnswers: vi.fn(), loadAllNameContactMatches: vi.fn(), loadCustomerNames: vi.fn(), loadRecentBidsWithCustomer: vi.fn(), loadPermitsByHouseNumber: vi.fn(), recordNameAnswer: vi.fn() }))
const answersIo = vi.hoisted(() => ({ loadBuilderAnswersGround: vi.fn() }))
const marketIo = vi.hoisted(() => ({ loadBuilderLookupOf: vi.fn(), recordLookupCheck: vi.fn() }))
vi.mock('../../lib/research/permitResearchIo', () => research)
// A company's page reads whether we ever called it and which names a person folded together (punch list #465). Here it reads neither.
vi.mock('../../lib/research/builderLastCallIo', () => ({ loadBuilderCalls: vi.fn(async () => ({ leads: 0, calls: 0, last: null })) }))
vi.mock('../../lib/research/builderNamesIo', () => ({ loadBuilderNameAnswers: vi.fn(async () => null), recordBuilderNameAnswers: vi.fn() }))
vi.mock('../../lib/research/bidSiteIo', () => siteIo)
vi.mock('../../lib/research/builderAnswersIo', () => answersIo)
vi.mock('../../lib/research/permitMarketIo', () => marketIo)

import { PermitBuilders } from './PermitBuilders'

const builder = (over: Partial<BuilderRow> & Pick<BuilderRow, 'key'>): BuilderRow => ({ name: null, sample_contact: null, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 1, open: 0, last_permit_on: '2026-11-03', plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, ...over })
const line = (over: Partial<ContactLine> & Pick<ContactLine, 'key' | 'contact'>): ContactLine => ({ permits: 1, open: 0, last_permit_on: '2026-11-01', declared: null, declared_permits: 0, cities: ['Austin'], ...over })
let n = 0
const job = (builderKey: string, contact: string): ResearchPermitRow =>
  ({ id: `p${++n}`, city: 'Austin', stage: 'applied', project_name: null, work_type: 'New commercial', area_sf: null, address: '900 Tanner Row', filed_on: '2026-11-05', declared_value: 2_400_000, contact, plumber: null, plumber_permit_on: null, verdict: null, verdict_reason_code: null, builder_key: builderKey }) as ResearchPermitRow

const SABLE = 'sablecreekconstruction'
const HALDEN = 'haldencommercial'
const BUILDERS: BuilderRow[] = [
  builder({ key: SABLE, sample_contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4, declared: 600_000, declared_permits: 3, cities: ['Austin'] }),
  builder({ key: HALDEN, name: 'Halden Commercial', sample_contact: 'Halden Commercial Group, Omar Reyes', permits: 7, open: 1, declared: 400_000, declared_permits: 3, cities: ['Austin'] }),
  builder({ key: 'juniperridgepartners', sample_contact: 'Dana Whitlock, Juniper Ridge Partners', permits: 2, open: 2, cities: ['Austin'] }),
]
const LINES: ContactLine[] = [
  line({ key: SABLE, contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4 }),
  line({ key: HALDEN, contact: 'DANA WHITLOCK, Halden Commercial Group', permits: 3, open: 1 }),
  line({ key: 'juniperridgepartners', contact: 'Dana Whitlock, Juniper Ridge Partners', permits: 2, open: 2 }),
  line({ key: HALDEN, contact: 'Halden Commercial Group, Omar Reyes', permits: 4 }),
]
const JOBS: Record<string, ResearchPermitRow[]> = {
  [SABLE]: [job(SABLE, 'Dana Whitlock, Sable Creek Construction'), job(SABLE, 'Dana Whitlock, Sable Creek Construction')],
  [HALDEN]: [job(HALDEN, 'Halden Commercial Group, Omar Reyes'), job(HALDEN, 'DANA WHITLOCK, Halden Commercial Group')],
}

function Address() {
  const { search } = useLocation()
  return <output data-address="">{search}</output>
}
const address = () => document.querySelector('[data-address]')?.textContent ?? ''
const draw = (builderKey: string) =>
  renderWithProviders(
    <>
      <PermitBuilders city="San Antonio" cities={['San Antonio', 'Austin', 'Seguin']} authUserId="u1" todayYmd="2026-11-11" isMobile={false} onChanged={() => {}} />
      <Address />
    </>,
    { route: `/prospects?tab=permits&view=builders&builder=${builderKey}` },
  )
const filersBox = async () => (await screen.findByText('Files their permits')).parentElement as HTMLElement

beforeEach(() => {
  forgetPeopleForSearch()
  research.loadBuilders.mockReset().mockResolvedValue(BUILDERS)
  research.loadBuildersOf.mockReset().mockResolvedValue(BUILDERS)
  research.loadBuilderContacts.mockReset().mockResolvedValue(LINES)
  research.loadPermitsOfBuilder.mockReset().mockResolvedValue([])
  research.loadBuilderStanding.mockReset().mockImplementation(async (_cities: unknown, key: string) => JOBS[key] ?? [])
  research.markBuilder.mockReset().mockResolvedValue(undefined)
  research.saveBuilder.mockReset().mockResolvedValue(undefined)
  research.pullPermitsBack.mockReset().mockResolvedValue(0)
  research.loadRecordsStart.mockReset().mockResolvedValue(null)
  siteIo.loadAllNameAnswers.mockReset().mockResolvedValue(null)
  siteIo.loadAllNameContactMatches.mockReset().mockResolvedValue([])
  siteIo.loadCustomerNames.mockReset().mockResolvedValue([])
  siteIo.loadRecentBidsWithCustomer.mockReset().mockResolvedValue([])
  siteIo.loadPermitsByHouseNumber.mockReset().mockResolvedValue([])
  siteIo.recordNameAnswer.mockReset().mockResolvedValue(undefined)
  answersIo.loadBuilderAnswersGround.mockReset().mockResolvedValue({ book: answerBook([], []), bids: [], me: 'u1', people: new Map() })
  marketIo.loadBuilderLookupOf.mockReset().mockResolvedValue({ rows: [], checks: [] })
  marketIo.recordLookupCheck.mockReset().mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('A company’s profile: also files for', () => {
  it('says how many other companies a filer files for, and the line opens the person’s page', async () => {
    draw(SABLE)
    const box = await filersBox()
    const link = await within(box).findByRole('link', { name: 'Also files for 2 other companies' })
    expect(link.getAttribute('href')).toBe('/prospects?tab=permits&view=builders&who=people&person=danawhitlock')
    expect(link.getAttribute('data-filer-also')).toBe('danawhitlock')
    // One read of the people for the page, the read the header's search makes.
    expect(research.loadBuilderContacts).toHaveBeenCalledTimes(1)
    fireEvent.click(link)
    await waitFor(() => expect(document.querySelector('[data-person-page]')?.getAttribute('data-person-page')).toBe('danawhitlock'))
    expect(document.querySelector('[data-builder-profile]')).toBeNull()
    expect(address()).toBe('?tab=permits&view=builders&who=people&person=danawhitlock')
  })

  it('draws the line under the filer it is true of, and none under a person who files for this company alone', async () => {
    draw(HALDEN)
    const box = await filersBox()
    const link = await within(box).findByRole('link', { name: 'Also files for 2 other companies' })
    expect(link.parentElement?.textContent).toContain('DANA WHITLOCK')
    expect(within(box).getAllByRole('link')).toHaveLength(1)
    expect(box.textContent).toContain('Omar Reyes')
  })

  it('draws no line when the people cannot be read', async () => {
    research.loadBuilderContacts.mockRejectedValue(new Error('the network is down'))
    draw(SABLE)
    const box = await filersBox()
    await waitFor(() => expect(research.loadBuilderContacts).toHaveBeenCalled())
    expect(within(box).queryByRole('link')).toBeNull()
    expect(box.textContent).toContain('Dana Whitlock')
  })
})
