import { describe, expect, it } from 'vitest'
import { buildBidSavePayload } from './bidFormPayload'
import type { BidEditFormValues } from './useBidEditForm'

function formValues(overrides: Partial<BidEditFormValues> = {}): BidEditFormValues {
  return {
    driveLink: ' https://drive/x ',
    plansLink: '',
    countToolingPlansLink: '',
    bidSubmissionLink: '',
    itbLinks: ['https://planhub/1', ''],
    projectName: '  Kingsbury Clinic ',
    projectId: '',
  developmentId: '',
    bidNumber: ' 403 ',
    address: '12925 FM 20',
    gcContactName: '',
    gcContactPhone: '',
    gcContactEmail: '',
    projectContactExpanded: true,
    estimatorId: 'est-1',
    accountManagerId: 'am-1',
    formServiceTypeId: 'st-plumbing',
    bidDueDate: '2026-09-04',
    bidDueTime: '14:00',
    estimatedJobStartDate: '',
    designDrawingPlanDate: '',
    schedule: { start: '', end: '', noEnd: false },
    submittedTo: '',
    outcome: '',
    lossReason: '',
    lossCategory: null,
    bidValue: '50000',
    acceptedAlternateTags: [],
    declinedAlternateTags: [],
    agreedValue: 'abc',
    profit: '',
    distanceFromOffice: ' 38.2 ',
    robotOptOut: false,
    robotWay: 'blind',
    lastContact: '',
    notes: '',
    gcCustomerId: 'cust-1',
    gcCustomerSearch: 'ACME GC',
    ...overrides,
  }
}

describe('buildBidSavePayload', () => {
  it('trims strings, nulls blanks, parses money, and always sets gc_builder_id null beside customer_id', () => {
    const p = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(p.drive_link).toBe('https://drive/x')
    expect(p.plans_link).toBeNull()
    expect(p.project_name).toBe('Kingsbury Clinic')
    expect(p.customer_id).toBe('cust-1')
    expect(p.gc_builder_id).toBeNull()
    expect(p.bid_value).toBe(50000)
    expect(p.agreed_value).toBeNull()
    expect(p.profit).toBeNull()
    expect(p.distance_from_office).toBe('38.2')
    expect(p.bid_date_sent).toBeNull()
    expect(p.outcome).toBeNull()
    expect(p.account_manager_id).toBe('am-1')
    expect(p.service_type_id).toBe('st-plumbing')
  })

  it('punch list #208: the development rides as its id, null when the picker reads None', () => {
    const inIt = buildBidSavePayload({ values: formValues({ developmentId: 'dev-harlow' }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(inIt.development_id).toBe('dev-harlow')
    const none = buildBidSavePayload({ values: formValues({ developmentId: '' }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(none.development_id).toBeNull()
  })

  it('due time only rides along with a due date', () => {
    const withDate = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(withDate.bid_due_time).toBe('14:00')
    const noDate = buildBidSavePayload({ values: formValues({ bidDueDate: '' }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(noDate.bid_due_date).toBeNull()
    expect(noDate.bid_due_time).toBeNull()
  })

  it('loss reason and category are written only while the outcome is lost', () => {
    const lost = buildBidSavePayload({
      values: formValues({ outcome: 'lost', lossReason: ' too high ', lossCategory: 'price' as BidEditFormValues['lossCategory'] }),
      bidDateSent: '2026-09-01',
      editing: true,
      canEditBidNumber: true,
    })
    expect(lost.outcome).toBe('lost')
    expect(lost.loss_reason).toBe('too high')
    expect(lost.loss_category).toBe('price')
    expect(lost.bid_date_sent).toBe('2026-09-01')
    const won = buildBidSavePayload({
      values: formValues({ outcome: 'won', lossReason: 'stale note', lossCategory: 'price' as BidEditFormValues['lossCategory'] }),
      bidDateSent: '',
      editing: true,
      canEditBidNumber: true,
    })
    expect(won.outcome).toBe('won')
    expect(won.loss_reason).toBeNull()
    expect(won.loss_category).toBeNull()
  })

  it('bid_number is written only on a saved bid by a role that may edit it', () => {
    const editor = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(editor.bid_number).toBe('403')
    const estimator = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: true, canEditBidNumber: false })
    expect('bid_number' in estimator).toBe(false)
    const creating = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: false, canEditBidNumber: true })
    expect('bid_number' in creating).toBe(false)
  })

  it('last_contact seeds a new bid only — saved bids derive it from contact entries', () => {
    const creating = buildBidSavePayload({ values: formValues({ lastContact: '2026-09-01T10:30' }), bidDateSent: '', editing: false, canEditBidNumber: false })
    expect(typeof creating.last_contact).toBe('string')
    const editing = buildBidSavePayload({ values: formValues({ lastContact: '2026-09-01T10:30' }), bidDateSent: '', editing: true, canEditBidNumber: false })
    expect('last_contact' in editing).toBe(false)
  })

  it('the accepted alternates ride only while the bid is won or started (v2.4211)', () => {
    const won = buildBidSavePayload({ values: formValues({ outcome: 'won', acceptedAlternateTags: ['Break room'] }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(won.accepted_alternate_tags).toEqual(['Break room'])
    const started = buildBidSavePayload({ values: formValues({ outcome: 'started_or_complete', acceptedAlternateTags: ['Break room'] }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(started.accepted_alternate_tags).toEqual(['Break room'])
    const open = buildBidSavePayload({ values: formValues({ outcome: '', acceptedAlternateTags: ['Break room'] }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(open.accepted_alternate_tags).toEqual([])
  })

  it('v2.4225: the declined alternates ride beside them, and clear the same way', () => {
    const won = buildBidSavePayload({ values: formValues({ outcome: 'won', acceptedAlternateTags: ['Break room'], declinedAlternateTags: ['Annex'] }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(won.declined_alternate_tags).toEqual(['Annex'])
    const open = buildBidSavePayload({ values: formValues({ outcome: '', declinedAlternateTags: ['Annex'] }), bidDateSent: '', editing: true, canEditBidNumber: true })
    expect(open.declined_alternate_tags).toEqual([])
  })
})

describe('the promised schedule (punch list #367)', () => {
  const build = (schedule: BidEditFormValues['schedule']) => buildBidSavePayload({ values: formValues({ schedule }), bidDateSent: '', editing: true, canEditBidNumber: true })
  it('writes the three columns for a schedule that is whole, and clears them for a bid with none', () => {
    expect(build({ start: '2025-07-01', end: '2026-12-31', noEnd: false })).toMatchObject({ schedule_start: '2025-07-01', schedule_end: '2026-12-31', schedule_open_ended: false })
    expect(build({ start: '2025-07-01', end: '2026-12-31', noEnd: true })).toMatchObject({ schedule_start: '2025-07-01', schedule_end: null, schedule_open_ended: true })
    expect(build({ start: '', end: '', noEnd: false })).toMatchObject({ schedule_start: null, schedule_end: null, schedule_open_ended: false })
  })
  it('a new bid with no schedule sends no schedule column, and one with a schedule sends all three', () => {
    const fresh = buildBidSavePayload({ values: formValues(), bidDateSent: '', editing: false, canEditBidNumber: false })
    expect('schedule_start' in fresh).toBe(false)
    expect('schedule_open_ended' in fresh).toBe(false)
    const withOne = buildBidSavePayload({ values: formValues({ schedule: { start: '2025-07-01', end: '', noEnd: true } }), bidDateSent: '', editing: false, canEditBidNumber: false })
    expect(withOne).toMatchObject({ schedule_start: '2025-07-01', schedule_end: null, schedule_open_ended: true })
  })
  it('leaves the columns out while the row still has a problem, so a half-said schedule is never written', () => {
    for (const half of [
      { start: '2025-07-01', end: '', noEnd: false },
      { start: '2025-07-01', end: '2025-06-01', noEnd: false },
      { start: '', end: '2026-12-31', noEnd: false },
    ]) {
      const p = build(half)
      expect('schedule_start' in p).toBe(false)
      expect('schedule_end' in p).toBe(false)
      expect('schedule_open_ended' in p).toBe(false)
    }
  })

  // Punch list #468, step 2: the way a robot bids on the bid.
  describe('robot_way', () => {
    const args = { bidDateSent: '', canEditBidNumber: false }
    it('leaves an unspecified way to the server and always writes an explicit blind choice', () => {
      for (const besideOffered of [false, undefined]) {
        const p = buildBidSavePayload({ ...args, values: formValues({ robotWay: '' }), editing: false, besideOffered })
        expect('robot_way' in p).toBe(false)
      }
      for (const besideOffered of [true, false]) {
        expect(buildBidSavePayload({ ...args, values: formValues({ robotWay: 'blind' }), editing: false, besideOffered }).robot_way).toBe('blind')
      }
    })
    it('a new bid nobody pressed starts Beside me where it is offered', () => {
      const p = buildBidSavePayload({ ...args, values: formValues({ robotWay: '' }), editing: false, besideOffered: true })
      expect(p.robot_way).toBe('beside')
      expect(p.robot_opt_out).toBe(false)
    })
    it('Beside me is never saved where it is not offered', () => {
      expect('robot_way' in buildBidSavePayload({ ...args, values: formValues({ robotWay: 'beside' }), editing: false })).toBe(false)
      expect(buildBidSavePayload({ ...args, values: formValues({ robotWay: 'beside' }), editing: true }).robot_way).toBe('blind')
    })
    it('a saved bid carries its way, for the prune to drop when no press changed it', () => {
      expect(buildBidSavePayload({ ...args, values: formValues({ robotWay: 'blind' }), editing: true, besideOffered: true }).robot_way).toBe('blind')
      expect(buildBidSavePayload({ ...args, values: formValues({ robotWay: 'beside' }), editing: true, besideOffered: true }).robot_way).toBe('beside')
    })
    it('Leave this one to me keeps the way under the opt-out', () => {
      const p = buildBidSavePayload({ ...args, values: formValues({ robotWay: 'beside', robotOptOut: true }), editing: true, besideOffered: true })
      expect(p.robot_opt_out).toBe(true)
      expect(p.robot_way).toBe('beside')
    })
  })
})
