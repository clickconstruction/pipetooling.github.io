/**
 * The trade partner portal's slice (P1a, read by P1b's gc-trade-portal): a trade never sees our price to the customer. Every field
 * outside the list carries a marked value here, and the slice's JSON must contain none of them, as a
 * number or as words. A field added to a table later is kept out until it is named in
 * TRADE_PORTAL_FIELDS, and naming one is a reviewed change.
 */
import { describe, expect, it } from 'vitest'
import { AWARDED_ELSEWHERE, TRADE_PORTAL_FIELDS, tradePortalSlice, type TradePortalRows } from '../../../supabase/functions/_shared/gcTradePortalSlice'

const ME = 'co-me'
const THEM = 'co-them'

/** The marked values: each one is something a trade must never read. */
const NEVER = {
  budget: 777777,
  generalConditions: 616161,
  contingencyPct: 4.321,
  feePct: 12.34,
  plug: 55555,
  cover: 44444,
  takenAlternate: 'TAKEN-ALTERNATE-SECRET',
  customerChangeOrderPrice: 98765,
  otherCompanyName: 'Rival Electric LLC',
  otherCompanyNumber: 123456,
  officeCallNote: 'OFFICE-CALL-NOTE-SECRET',
  officeQuoteNote: 'OFFICE-QUOTE-NOTE-SECRET',
  declineNote: 'DECLINE-NOTE-SECRET',
  lostNote: 'LOST-NOTE-SECRET',
  wonBy: 'WON-BY-SECRET',
  customerId: 'cust-SECRET',
  ownBidId: 'own-bid-SECRET',
  vettingNote: 'VETTING-NOTE-SECRET',
  otherQuestion: 'OTHER-QUESTION-SECRET',
  otherAsker: 'Rival Electric asked',
  otherMessage: 'OTHER-MESSAGE-SECRET',
  removedPerson: 'REMOVED-PERSON-SECRET',
  companyNote: 'COMPANY-NOTE-SECRET',
  architect: 'arch-SECRET',
  projectManagerId: 'pm-user-SECRET',
  otherProject: 'OTHER-PROJECT-SECRET',
  // Its work (P4b-i): of a change order made of its request it reads only its part.
  changeOrderPct: 61.75,
  changeOrderWords: 'CO-WORDS-TO-CUSTOMER-SECRET',
  otherChangeOrderCost: 24242,
  otherAward: 'inv-THEM-AWARD-SECRET',
  otherSowPrice: 86420,
  cancelledSowPrice: 97531,
  otherChargeAmount: 13579,
  otherCharge: 'OTHER-CHARGE-SECRET',
  otherRequest: 'OTHER-REQUEST-SECRET',
  chargeMadeBy: 'u-CHARGE-MAKER-SECRET',
  chargeSettledBy: 'u-CHARGE-SETTLER-SECRET',
  signerIp: 'SIGNER-IP-SECRET',
  // Its papers (B6-b-ii): where each stands, never its link, its body, its values or another company's.
  paperLink: 'https://example.com/PAPER-LINK-SECRET',
  paperValues: 'PAPER-FORM-VALUES-SECRET',
  paperBody: 'PAPER-BODY-SECRET',
  otherPaper: 'paper-THEM-SECRET',
  // Its vetting form (P5b-1): that it sent it and when, never its answers, which the office reads.
  vettingAnswer: 'VETTING-ANSWER-SECRET',
  // Its files (punch list #205, PR 4): what each is, its name, its link and its day, never the Drive file's id, its record,
  // its bytes or its type, nor another company's file or one on another project.
  driveFileId: 'DRIVE-FILE-ID-SECRET',
  fileRecord: 'FILE-RECORD-SECRET',
  fileBytes: 31337,
  otherFile: 'OTHER-COMPANY-FILE-SECRET',
  otherProjectFile: 'OTHER-PROJECT-FILE-SECRET',
  // Its statement of work's lines (P2c-ii): never another company's, never a cancelled one's, never the signer's image.
  otherSowLine: 'OTHER-SOW-LINE-SECRET',
  otherSowLineAmount: 31313,
  cancelledSowLine: 'CANCELLED-SOW-LINE-SECRET',
  signerSignaturePath: 'gc-sows/SIGNATURE-PATH-SECRET.png',
  lineChangeOrder: 'co-LINE-SECRET',
  // The job's work (P5c-1): never who of ours typed it, an RFI's cost or change order, an RFI on our own work, a punch
  // item taken off, or another company's work on a trade it does not hold.
  recordedBy: 'u-RECORDER-SECRET',
  emailLog: 'log-EMAIL-SECRET',
  rfiCost: 42424,
  rfiChangeOrder: 'co-RFI-SECRET',
  ourOwnRfi: 'OUR-OWN-WORK-RFI-SECRET',
  removedPunch: 'REMOVED-PUNCH-SECRET',
  punchAddedBy: 'u-PUNCH-ADDER-SECRET',
  otherSubmittal: 'OTHER-SUBMITTAL-SECRET',
  otherRfi: 'OTHER-RFI-SECRET',
  otherPunch: 'OTHER-PUNCH-SECRET',
  otherDrawNet: 51515,
  sentChangePrice: 76543,
  olderReport: 37.5,
} as const

function rows(): TradePortalRows {
  return {
    company: { id: ME, name: 'Test Electric', contact_name: 'Dana Whitfield', email: 'dana@example.com', phone: '210-555-0100', trades: ['Electrical'], contact_gets: null, address: '1 Main St', license: 'TECL 1', lang: 'en', portal_opened_on: null, vetting_status: null, vetting_limit: null, vetting_decided_on: null, vetting_decided_by: 'u-office', vetting_note: NEVER.vettingNote, created_by: 'u-office' },
    people: [
      { id: 'pp1', company_id: ME, name: 'Marcus Lee', email: 'marcus@example.com', role: 'Bookkeeper', gets: ['pay'], added_by: 'trade', removed_at: null },
      { id: 'pp2', company_id: ME, name: NEVER.removedPerson, email: 'gone@example.com', role: '', gets: ['job'], added_by: 'office', removed_at: '2026-10-01T00:00:00Z' },
    ],
    invites: [
      { id: 'inv-me', package_id: 'pkg-elec', company_id: ME, status: 'bid', invited_on: '2026-09-28', invited_by: 'u-office', seen_rev: 0, declined_why: null, decline_reason: null, decline_note: '', declined_on: null, plugs: { 'si-2': NEVER.plug }, exclusion_covers: { 'Permits and fees': NEVER.cover }, taken_alternates: [NEVER.takenAlternate] },
      { id: 'inv-them', package_id: 'pkg-elec', company_id: THEM, status: 'declined', invited_on: '2026-09-28', seen_rev: 0, declined_why: 'cant', decline_reason: 'busy', decline_note: NEVER.declineNote, declined_on: '2026-09-29', plugs: {}, exclusion_covers: {}, taken_alternates: [] },
    ],
    quotes: [
      { id: 'q-me', invite_id: 'inv-me', amount: 64200, based_on_rev: 0, submitted_on: '2026-10-01', includes: { 'si-1': 'yes', 'si-2': 'no' }, note: NEVER.officeQuoteNote, good_for_days: 30, alternates: [], quote_file: '', sov: null, exclusions: null, exclusions_answered: null, source: 'office', created_by: 'u-office' },
      { id: 'q-them', invite_id: 'inv-them', amount: NEVER.otherCompanyNumber, based_on_rev: 0, submitted_on: '2026-10-01', includes: {}, note: '', source: 'trade' },
    ],
    contacts: [
      { id: 'c1', company_id: ME, invite_id: 'inv-me', contacted_on: '2026-09-30', by_user_id: 'u-office', by_name: 'Wendi', how: 'call', note: NEVER.officeCallNote, promised_by: '2026-10-02' },
      { id: 'c2', company_id: ME, invite_id: 'inv-me', contacted_on: '2026-10-01', by_user_id: null, by_name: 'Dana Whitfield', how: 'portal', note: 'Friday at the latest', promised_by: '2026-10-03' },
      { id: 'c3', company_id: ME, invite_id: null, contacted_on: '2026-09-01', by_name: 'Wendi', how: 'note', note: NEVER.companyNote, promised_by: null },
      { id: 'c4', company_id: THEM, invite_id: 'inv-them', contacted_on: '2026-09-30', how: 'call', note: NEVER.officeCallNote, promised_by: null },
    ],
    promises: [{ id: 'pr1', company_id: ME, kind: 'insurance', project_id: null, package_id: null, what: 'the renewed insurance certificate', due_on: '2026-10-09', made_on: '2026-10-01', source: 'trade', kept_on: null, created_by: 'u-office' }],
    projects: [
      {
        project: { id: 'proj-1', name: 'Fair Oaks Shops', address: '9 Oak Rd', customer_id: NEVER.customerId, plans_link: null, master_user_id: 'u-office' },
        gc: { project_id: 'proj-1', stage: 'pursuing', bid_due: '2026-10-16', lost_on: null, lost_why: null, lost_note: NEVER.lostNote, won_by: NEVER.wonBy, general_conditions: NEVER.generalConditions, contingency_pct: NEVER.contingencyPct, fee_pct: NEVER.feePct, architect_customer_id: NEVER.architect, project_manager_user_id: NEVER.projectManagerId, size_note: '', sq_ft: 12000 },
        team: [{ role: 'projectManager', name: 'Avery Lin', phone: '210-555-0199', email: 'avery@example.com', user_id: NEVER.projectManagerId }],
      },
      {
        project: { id: 'proj-2', name: NEVER.otherProject, address: '', customer_id: NEVER.customerId },
        gc: { project_id: 'proj-2', stage: 'pursuing', bid_due: null, general_conditions: NEVER.generalConditions },
        team: [],
      },
    ],
    packages: [
      { id: 'pkg-elec', project_id: 'proj-1', trade: 'Electrical', position: 3, budget: NEVER.budget, ours: false, own_bid_id: NEVER.ownBidId },
      { id: 'pkg-other', project_id: 'proj-2', trade: 'Roofing', position: 1, budget: NEVER.budget, ours: false, own_bid_id: null },
    ],
    scopeItems: [
      { id: 'si-1', package_id: 'pkg-elec', position: 0, label: 'Panels and feeders', sheets: ['E-101'], specs: null, added_in_set_id: null },
      { id: 'si-x', package_id: 'pkg-other', position: 0, label: NEVER.otherProject, sheets: null, specs: null, added_in_set_id: null },
    ],
    exclusions: [{ id: 'ex-1', package_id: 'pkg-elec', position: 0, label: 'Permits and fees', by: 'the owner' }],
    sets: [
      { id: 'set-0', project_id: 'proj-1', rev: 0, label: 'Bid set', kind: 'bid', issued_on: '2026-09-25', note: '', drive_url: 'https://drive.google.com/x', drive_access: 'anyone', checked_by_user_id: NEVER.projectManagerId, created_by: 'u-office' },
      { id: 'set-x', project_id: 'proj-2', rev: 0, label: NEVER.otherProject, kind: 'bid', issued_on: '2026-09-25', note: '', drive_url: '' },
    ],
    setItems: [{ id: 'it-1', set_id: 'set-0', position: 0, kind: 'sheet', number: 'E-101', title: 'Power plan', change: 'issued', was_title: null, discipline: null, page: 4 }],
    questions: [
      { id: 'qu-mine', project_id: 'proj-1', package_id: 'pkg-elec', company_id: ME, asked_by_name: 'Test Electric', text: 'Which panel schedule?', sheets: ['E-101'], asked_on: '2026-10-01', sent_to_architect_on: null, answered_on: null, answer: '', answer_sent_to: [], in_set_id: null },
      { id: 'qu-them-answered', project_id: 'proj-1', package_id: 'pkg-elec', company_id: THEM, asked_by_name: NEVER.otherAsker, text: 'Is the feeder copper?', sheets: [], asked_on: '2026-09-30', answered_on: '2026-10-01', answer: 'Copper.', answer_sent_to: [ME, THEM], in_set_id: null },
      { id: 'qu-them-open', project_id: 'proj-1', package_id: 'pkg-elec', company_id: THEM, asked_by_name: NEVER.otherAsker, text: NEVER.otherQuestion, sheets: [], asked_on: '2026-09-30', answered_on: null, answer: '', answer_sent_to: [], in_set_id: null },
    ],
    messages: [
      { id: 'm1', company_id: ME, project_id: 'proj-1', kind: 'invite', mail_group: 'quotes', msg_key: 'proj-1:invite:pkg-elec', lang: 'en', subject: 'Quote Electrical on Fair Oaks Shops', lines: ['Hello Dana,'], to_names: ['Dana Whitfield'], sent_on: '2026-09-28', sent_by: 'u-office', email_send_log_id: 'log-1' },
      { id: 'm2', company_id: THEM, project_id: 'proj-1', kind: 'invite', mail_group: 'quotes', msg_key: 'x', lang: 'en', subject: NEVER.otherMessage, lines: [], to_names: [NEVER.otherCompanyName], sent_on: '2026-09-28' },
    ],
    setSends: [
      { set_id: 'set-0', company_id: ME, touched: true, email_send_log_id: 'log-2' },
      { set_id: 'set-0', company_id: THEM, touched: false, email_send_log_id: 'log-3' },
      { set_id: 'set-x', company_id: ME, touched: true },
    ],
    sows: [],
    backCharges: [],
    changeRequests: [],
    changeOrders: [],
  }
}

/**
 * The same rows with work on them (P4b-i): a job of ours where this company's Electrical is awarded and
 * signed, with a charge and a change request whose change order is with the customer; another company
 * awarded Fair Oaks' Electrical, with its own statement of work, charge, request and change order; and a
 * statement of work of ours that was cancelled.
 */
function workRows(): TradePortalRows {
  const r = rows()
  return {
    ...r,
    invites: [...r.invites, { id: 'inv-job', package_id: 'pkg-job', company_id: ME, status: 'bid', invited_on: '2026-08-01', seen_rev: 1, plugs: { 'si-9': NEVER.plug } }],
    projects: [
      ...r.projects,
      { project: { id: 'proj-3', name: 'Hill Country Clinic', address: '3 Hill Rd', customer_id: NEVER.customerId }, gc: { project_id: 'proj-3', stage: 'building', bid_due: '2026-08-15', fee_pct: NEVER.feePct }, team: [] },
    ],
    packages: [
      ...r.packages.map((p) => (p.id === 'pkg-elec' ? { ...p, awarded_invite_id: NEVER.otherAward } : p)),
      { id: 'pkg-job', project_id: 'proj-3', trade: 'Electrical', position: 0, budget: NEVER.budget, awarded_invite_id: 'inv-job', awarded_by: 'u-office' },
    ],
    sows: [
      { id: 'sow-me', package_id: 'pkg-job', invite_id: 'inv-job', company_id: ME, status: 'signed', price: 48600, retainage_pct: 10, based_on_rev: 1, sent_on: '2026-08-20', signed_on: '2026-08-22', excluded: [{ name: 'Permits and fees', by: 'the owner' }], signer_ip: NEVER.signerIp, signer_signature_storage_path: NEVER.signerSignaturePath, created_by: 'u-office' },
      { id: 'sow-cancelled', package_id: 'pkg-elec', invite_id: 'inv-me', company_id: ME, status: 'cancelled', price: NEVER.cancelledSowPrice, retainage_pct: 10, based_on_rev: 0 },
      { id: 'sow-them', package_id: 'pkg-elec', invite_id: NEVER.otherAward, company_id: THEM, status: 'signed', price: NEVER.otherSowPrice, retainage_pct: 5, based_on_rev: 0 },
    ],
    sowLines: [
      { id: 'sl-2', sow_id: 'sow-me', position: 1, label: 'Trim', amount: 18600, scope_item_id: 'si-9', change_order_id: null },
      { id: 'sl-1', sow_id: 'sow-me', position: 0, label: 'Rough-in', amount: 30000, scope_item_id: 'si-8', change_order_id: null },
      { id: 'sl-co', sow_id: 'sow-me', position: 2, label: 'Two more circuits', amount: 3400, scope_item_id: null, change_order_id: NEVER.lineChangeOrder },
      { id: 'sl-them', sow_id: 'sow-them', position: 0, label: NEVER.otherSowLine, amount: NEVER.otherSowLineAmount, scope_item_id: null },
      { id: 'sl-cancelled', sow_id: 'sow-cancelled', position: 0, label: NEVER.cancelledSowLine, amount: 1, scope_item_id: null },
    ],
    backCharges: [
      { id: 'bc-me', project_id: 'proj-3', package_id: 'pkg-job', company_id: ME, sow_id: 'sow-me', amount: 850, reason: 'Cleanup after rough-in.', photo_url: 'https://drive.google.com/file/d/bc', sent_on: '2026-10-01', answer_by: '2026-10-06', status: 'kept', answered_on: '2026-10-02', answer_note: 'We swept before we left.', settled_on: '2026-10-08', settled_note: 'Our photos show the scraps.', settled_by: NEVER.chargeSettledBy, taken_draw_id: null, taken_on: null, created_by: NEVER.chargeMadeBy, created_at: '2026-10-01T15:00:00Z' },
      { id: 'bc-them', project_id: 'proj-1', package_id: 'pkg-elec', company_id: THEM, sow_id: 'sow-them', amount: NEVER.otherChargeAmount, reason: NEVER.otherCharge, sent_on: '2026-10-01', answer_by: '2026-10-06', status: 'open' },
    ],
    changeRequests: [
      { id: 'cr-me', project_id: 'proj-3', package_id: 'pkg-job', company_id: ME, sow_id: 'sow-me', asked_on: '2026-09-30', description: 'Two more circuits for the added chairs.', reason: 'owner', amount: 3400, days: 1, file_url: null, change_order_id: 'co-me', turned_down_on: null, turned_down_note: null, created_at: '2026-09-30T15:00:00Z' },
      { id: 'cr-them', project_id: 'proj-1', package_id: 'pkg-elec', company_id: THEM, sow_id: 'sow-them', asked_on: '2026-09-30', description: NEVER.otherRequest, reason: 'field', amount: 999, days: 0, change_order_id: 'co-them' },
    ],
    changeOrders: [
      { id: 'co-me', project_id: 'proj-3', number: 2, description: NEVER.changeOrderWords, reason: 'owner', package_id: 'pkg-job', cost: 3400, price: NEVER.customerChangeOrderPrice, status: 'sent', sent_on: '2026-10-03', answered_on: null, pct_done: NEVER.changeOrderPct },
      // A change order sent to the trade (U6a): its description is what the trade signs; its price never passes.
      { id: 'co-sent', project_id: 'proj-3', number: 4, description: 'Two outlets in exam room 4.', reason: 'owner', package_id: 'pkg-job', cost: 900, price: NEVER.sentChangePrice, status: 'signed', sent_on: '2026-10-05', answered_on: '2026-10-06', pct_done: NEVER.changeOrderPct },
      { id: 'co-them', project_id: 'proj-1', number: 3, description: NEVER.otherRequest, reason: 'field', package_id: 'pkg-elec', cost: NEVER.otherChangeOrderCost, price: NEVER.customerChangeOrderPrice, status: 'draft' },
    ],
    // The job's work (P5c-1), on its awarded Electrical (pkg-job) and on Fair Oaks' Electrical, awarded to another.
    submittals: [
      { id: 'sub-me', project_id: 'proj-3', package_id: 'pkg-job', number: '26 24 16-01', title: 'Panelboards', kind: 'product data', spec_section: '26 24 16', lead_days: 14, needed_by: '2026-10-20', asked_on: '2026-10-01', created_by: NEVER.recordedBy, created_at: '2026-10-01T15:00:00Z' },
      { id: 'sub-them', project_id: 'proj-1', package_id: 'pkg-elec', number: '26 05 19-01', title: NEVER.otherSubmittal, kind: 'samples', lead_days: 7, asked_on: '2026-10-01', created_at: '2026-10-01T15:00:00Z' },
    ],
    submittalHolds: [
      { submittal_id: 'sub-me', scope_item_id: 'si-8' },
      { submittal_id: 'sub-them', scope_item_id: 'si-1' },
    ],
    submittalRounds: [
      { id: 'sr-me-1', submittal_id: 'sub-me', round: 1, sent_on: '2026-10-03', sent_by: 'trade', recorded_by: NEVER.recordedBy, file_name: 'panels.pdf', drive_url: null, note: 'Square D.', to_architect_on: '2026-10-04', email_send_log_id: NEVER.emailLog, answered_on: '2026-10-07', answer: 'revise', answer_note: 'Use the 42-circuit panel.', created_at: '2026-10-03T15:00:00Z' },
      { id: 'sr-them-1', submittal_id: 'sub-them', round: 1, sent_on: '2026-10-03', sent_by: 'trade', file_name: NEVER.otherSubmittal, note: '' },
    ],
    rfis: [
      { id: 'rfi-me', project_id: 'proj-3', number: 3, question: 'Is the exam room 2 panel recessed?', sheets: ['E-201'], package_id: 'pkg-job', asked_by_company_id: ME, recorded_by: null, asked_on: '2026-10-05', needed_days: 3, sent_to_architect_on: '2026-10-05', email_send_log_id: NEVER.emailLog, answered_on: '2026-10-06', answer_text: 'Recessed.', answered_by: 'architect', impact: 'cost', cost: NEVER.rfiCost, days: 1, change_order_id: NEVER.rfiChangeOrder, created_at: '2026-10-05T15:00:00Z' },
      { id: 'rfi-ours', project_id: 'proj-3', number: 4, question: NEVER.ourOwnRfi, sheets: [], package_id: null, asked_by_company_id: null, recorded_by: NEVER.recordedBy, asked_on: '2026-10-05', needed_days: 3 },
      { id: 'rfi-them', project_id: 'proj-1', number: 1, question: NEVER.otherRfi, sheets: [], package_id: 'pkg-elec', asked_by_company_id: THEM, asked_on: '2026-10-05', needed_days: 3 },
    ],
    rfiHolds: [
      { rfi_id: 'rfi-me', scope_item_id: 'si-8' },
      { rfi_id: 'rfi-ours', scope_item_id: 'si-x' },
    ],
    punch: [
      { id: 'pu-me', project_id: 'proj-3', package_id: 'pkg-job', position: 0, text: 'Cover plate missing in exam room 2.', where_on: 'Exam 2', photo_url: null, added_on: '2026-10-08', added_by: NEVER.punchAddedBy, fixed_on: null, checked_on: null, checked_by: null, sent_back_times: 0, sent_back_note: null, sent_back_on: null, removed_at: null },
      { id: 'pu-removed', project_id: 'proj-3', package_id: 'pkg-job', position: 1, text: NEVER.removedPunch, added_on: '2026-10-08', sent_back_times: 0, removed_at: '2026-10-09T15:00:00Z', removed_by: NEVER.recordedBy },
      { id: 'pu-them', project_id: 'proj-1', package_id: 'pkg-elec', position: 0, text: NEVER.otherPunch, added_on: '2026-10-08', sent_back_times: 0, removed_at: null },
    ],
    draws: [
      { id: 'dr-me-1', sow_id: 'sow-me', number: 1, seq: 1, requested_on: '2026-09-25', status: 'paid', gross: 20000, retainage: 2000, net: 18000, final: false, waiver: 'conditional', waiver_on: null, approved_on: '2026-09-27', paid_on: '2026-10-02', asked: null, sent_back_on: null, sent_back_note: null, period_to: '2026-09-25', address: '1 Main St', license: 'TECL 1', signed_by: 'Dana Whitfield', signed_title: 'Owner', signed_on: '2026-09-25', file_name: null, drive_url: null, recorded_by: NEVER.recordedBy, created_at: '2026-09-25T15:00:00Z' },
      { id: 'dr-them-1', sow_id: 'sow-them', number: 1, seq: 2, requested_on: '2026-09-25', status: 'approved', gross: 60000, retainage: 3000, net: NEVER.otherDrawNet, final: false, waiver: 'conditional' },
    ],
    drawLines: [
      { draw_id: 'dr-me-1', sow_line_id: 'sl-1', to_pct: 60, stored: 0, we_see: null },
      { draw_id: 'dr-them-1', sow_line_id: 'sl-them-1', to_pct: 80, stored: 0, we_see: null },
    ],
    lineReports: [
      { id: 'lr-1', sow_line_id: 'sl-1', pct: NEVER.olderReport, reported_on: '2026-09-20', company_id: ME, recorded_by: null, seq: 1 },
      { id: 'lr-2', sow_line_id: 'sl-1', pct: 70, reported_on: '2026-10-08', company_id: ME, recorded_by: NEVER.recordedBy, seq: 5 },
    ],
    changeSends: [{ change_order_id: 'co-sent', sow_id: 'sow-me', sent_on: '2026-10-05', sent_by: NEVER.recordedBy, signed_on: '2026-10-06', sow_line_id: 'sl-co', recorded_by: null }],
    papers: [
      { id: 'paper-msa', company_id: ME, person_name: `gc-company:${ME}`, document_name: 'Master Subcontract Agreement', doc_type: 'agreement', status: 'signed', sent_at: '2026-08-01T15:00:00Z', signed_at: '2026-08-02', expires_at: null, url: NEVER.paperLink, form_values: { name: NEVER.paperValues }, signing_body_html: NEVER.paperBody },
      { id: NEVER.otherPaper, company_id: THEM, doc_type: 'agreement', status: 'signed', sent_at: '2026-08-01T15:00:00Z', signed_at: '2026-08-02', expires_at: null },
    ],
    vettingForm: { company_id: ME, license: 'TECL 12345', insurance: NEVER.vettingAnswer, years_in_business: 5, reference_list: NEVER.vettingAnswer, reference_rows: [{ name: NEVER.vettingAnswer, phone: NEVER.vettingAnswer }, { name: NEVER.vettingAnswer, phone: NEVER.vettingAnswer }], past_jobs: NEVER.vettingAnswer, sent_on: '2026-10-09' },
    files: [
      { id: 'f-mine', company_id: ME, project_id: 'proj-3', package_id: 'pkg-job', purpose: 'note', paper: null, record_id: NEVER.fileRecord, name: 'Dump ticket.jpg', mime: 'image/jpeg', bytes: NEVER.fileBytes, drive_file_id: NEVER.driveFileId, drive_url: 'https://drive.google.com/file/d/f-mine/view', uploaded_at: '2026-10-10T15:00:00Z', made_by: 'trade' },
      { id: 'f-them', company_id: THEM, project_id: 'proj-3', package_id: 'pkg-job', purpose: 'change', paper: null, record_id: null, name: NEVER.otherFile, mime: 'image/jpeg', bytes: 1, drive_file_id: 'x', drive_url: 'https://drive.google.com/file/d/f-them/view', uploaded_at: '2026-10-10T15:00:00Z', made_by: 'trade' },
      { id: 'f-elsewhere', company_id: ME, project_id: 'proj-OTHER', package_id: null, purpose: 'note', paper: null, record_id: null, name: NEVER.otherProjectFile, mime: 'image/jpeg', bytes: 1, drive_file_id: 'y', drive_url: 'https://drive.google.com/file/d/f-elsewhere/view', uploaded_at: '2026-10-10T15:00:00Z', made_by: 'trade' },
    ],
  }
}

describe('a trade never sees our price to the customer', () => {
  const json = JSON.stringify(tradePortalSlice(workRows(), ME))

  it.each(Object.entries(NEVER))('never carries %s', (_name, value) => {
    expect(json).not.toContain(String(value))
  })

  it('names only reviewed fields, never our money', () => {
    const named = Object.values(TRADE_PORTAL_FIELDS).flat()
    for (const f of ['drive_file_id', 'record_id', 'bytes', 'mime', 'budget', 'general_conditions', 'contingency_pct', 'fee_pct', 'plugs', 'exclusion_covers', 'taken_alternates', 'own_bid_id', 'won_by', 'lost_note', 'customer_id', 'vetting_note', 'answer_sent_to', 'asked_by_name', 'decline_note', 'pct_done', 'days_on_chart', 'created_by', 'settled_by', 'awarded_by', 'signer_ip', 'url', 'form_values', 'signing_body_html', 'person_name', 'public_token_hash', 'signer_signature_storage_path', 'signer_user_agent', 'their_sov', 'recorded_by', 'email_send_log_id', 'asked_by_company_id', 'removed_at', 'removed_by', 'checked_by', 'reference_list', 'past_jobs', 'years_in_business']) {
      expect(named).not.toContain(f)
    }
  })
})

describe('what a company reads about itself', () => {
  const slice = tradePortalSlice(rows(), ME)

  it('reads its own ask, its quote and the day it gave, with its own words only', () => {
    expect(slice.invites.map((i) => i.id)).toEqual(['inv-me'])
    expect(slice.quotes.map((q) => [q.id, q.amount, q.note])).toEqual([['q-me', 64200, '']])
    expect(slice.contacts.map((c) => [c.id, c.how, c.promised_by, c.note])).toEqual([
      ['c1', 'call', '2026-10-02', ''],
      ['c2', 'portal', '2026-10-03', 'Friday at the latest'],
    ])
  })

  it('reads the asked project, its trade, its plans and who to call, and no other project', () => {
    expect(slice.projects.map((p) => [p.project.name, p.gc.stage, p.team.map((t) => t.name)])).toEqual([['Fair Oaks Shops', 'pursuing', ['Avery Lin']]])
    expect(slice.packages.map((p) => [p.id, p.trade])).toEqual([['pkg-elec', 'Electrical']])
    expect(slice.scopeItems.map((s) => s.id)).toEqual(['si-1'])
    expect(slice.sets.map((s) => s.label)).toEqual(['Bid set'])
    expect(slice.setItems.map((i) => i.number)).toEqual(['E-101'])
  })

  it('reads its own questions, and an answer sent to it without who asked', () => {
    expect(slice.questions.map((q) => [q.id, q.mine])).toEqual([
      ['qu-mine', true],
      ['qu-them-answered', false],
    ])
  })

  it('reads which sets changed its trade, on its own projects only', () => {
    expect(slice.setSends).toEqual([{ set_id: 'set-0', touched: true }])
  })

  it('reads its people still on its emails, and the messages we sent it', () => {
    expect(slice.people.map((p) => p.name)).toEqual(['Marcus Lee'])
    expect(slice.messages.map((m) => m.subject)).toEqual(['Quote Electrical on Fair Oaks Shops'])
  })

  it('reads nothing of another company’s ask when its own link opens', () => {
    const theirs = tradePortalSlice(rows(), THEM)
    expect(theirs.invites.map((i) => i.id)).toEqual(['inv-them'])
    expect(JSON.stringify(theirs)).not.toContain('64200')
    expect(JSON.stringify(theirs)).not.toContain('Friday at the latest')
  })
})

describe('its own work, and only its part of a change order (P4b-i)', () => {
  const slice = tradePortalSlice(workRows(), ME)

  it('reads its own award, and another company’s only as elsewhere, never which ask', () => {
    expect(slice.packages.map((p) => [p.id, p.awarded_invite_id])).toEqual([
      ['pkg-elec', AWARDED_ELSEWHERE],
      ['pkg-job', 'inv-job'],
    ])
    expect(tradePortalSlice(rows(), ME).packages.map((p) => p.awarded_invite_id)).toEqual([null])
  })

  it('reads its own statement of work, never one cancelled or another company’s', () => {
    expect(slice.sows).toEqual([
      { id: 'sow-me', package_id: 'pkg-job', invite_id: 'inv-job', status: 'signed', price: 48600, retainage_pct: 10, based_on_rev: 1, sent_on: '2026-08-20', signed_on: '2026-08-22', excluded: [{ name: 'Permits and fees', by: 'the owner' }] },
    ])
  })

  it('reads its statement of work’s paper while sent and its clauses as signed (Messages, cut 4c, v2.5329)', () => {
    const paper = { revision: 3, en: { paperId: 'doc-sow', revision: 3, lang: 'en' }, es: { paperId: 'doc-sow', revision: 3, lang: 'es' } }
    const kept = { paperId: 'doc-sow', revision: 3, lang: 'en', title: 'Statement of work' }
    const r = workRows()
    const built = tradePortalSlice({ ...r, sows: (r.sows ?? []).map((s) => (s.id === 'sow-me' ? { ...s, paper_id: 'doc-sow', clause_paper: paper, paper_revision: 3, clause_versions: kept } : s)) }, ME)
    expect(built.sows[0]).toMatchObject({ id: 'sow-me', clause_paper: paper, paper_revision: 3, clause_versions: kept })
  })

  it('reads the lines of its own statement of work only, with the scope item each one is (P2c-ii)', () => {
    expect(slice.sowLines.map((l) => [l.id, l.label, l.amount, l.scope_item_id])).toEqual([
      ['sl-2', 'Trim', 18600, 'si-9'],
      ['sl-1', 'Rough-in', 30000, 'si-8'],
      ['sl-co', 'Two more circuits', 3400, null],
    ])
    expect(Object.keys(slice.sowLines[0] ?? {})).toEqual(['id', 'sow_id', 'position', 'label', 'amount', 'scope_item_id'])
  })

  it('reads its own charges with the office’s note, never who made or settled them', () => {
    expect(slice.backCharges.map((c) => [c.id, c.amount, c.status, c.answer_note, c.settled_note])).toEqual([['bc-me', 850, 'kept', 'We swept before we left.', 'Our photos show the scraps.']])
    expect(Object.keys(slice.backCharges[0] ?? {})).not.toEqual(expect.arrayContaining(['created_by']))
    expect(Object.keys(slice.backCharges[0] ?? {})).not.toEqual(expect.arrayContaining(['settled_by']))
  })

  it('reads its own change requests, and of the change order one became only its part', () => {
    expect(slice.changeRequests.map((r) => [r.id, r.change_order_id])).toEqual([['cr-me', 'co-me']])
    // The one its request became, as its part only: no description, no price (P4b-i).
    expect(slice.changeOrders.find((o) => o.id === 'co-me')).toEqual({ id: 'co-me', number: 2, status: 'sent', sent_on: '2026-10-03', answered_on: null, cost: 3400, package_id: 'pkg-job', reason: 'owner' })
  })

  it('reads where its own papers stand, never their link, body or values, nor another company’s papers', () => {
    expect(slice.papers).toEqual([{ id: 'paper-msa', company_id: ME, doc_type: 'agreement', status: 'signed', sent_at: '2026-08-01T15:00:00Z', signed_at: '2026-08-02', expires_at: null }])
  })

  it('reads its own files on its own projects, never the Drive id, the record or the bytes, nor another company’s (punch list #205, PR 4)', () => {
    const slice = tradePortalSlice(workRows(), ME)
    expect(slice.files).toEqual([{ id: 'f-mine', project_id: 'proj-3', purpose: 'note', paper: null, name: 'Dump ticket.jpg', drive_url: 'https://drive.google.com/file/d/f-mine/view', uploaded_at: '2026-10-10T15:00:00Z', made_by: 'trade' }])
    expect(tradePortalSlice(rows(), ME).files).toEqual([])
  })

  it('reads the day it sent its vetting form, its license and whether its references are in, never its other answers, nor another company’s form (P5b-1, punch list #499)', () => {
    expect(slice.vettingForm).toEqual({ company_id: ME, sent_on: '2026-10-09', license: 'TECL 12345', references_in: true })
    const form = (more: Record<string, unknown>) => tradePortalSlice({ ...rows(), vettingForm: { company_id: ME, sent_on: '2026-10-09', license: '', reference_list: '', reference_rows: null, ...more } }, ME).vettingForm
    // Two rows are in; one row is not; references in words alone (a form from before the rows) are in.
    expect([form({})?.references_in, form({ reference_rows: [{ name: 'A', phone: '1' }] })?.references_in, form({ reference_list: 'Ann 555-0101' })?.references_in]).toEqual([false, false, true])
    expect(tradePortalSlice({ ...rows(), vettingForm: { company_id: THEM, sent_on: '2026-10-09' } }, ME).vettingForm).toBeNull()
    expect(tradePortalSlice({ ...rows(), vettingForm: null }, ME).vettingForm).toBeNull()
  })

  it('reads nothing of this company’s work when another company’s link opens', () => {
    const theirs = tradePortalSlice(workRows(), THEM)
    expect([theirs.sows.map((s) => s.id), theirs.sowLines.map((l) => l.id), theirs.backCharges.map((c) => c.id), theirs.changeRequests.map((r) => r.id), theirs.changeOrders.map((o) => o.id)]).toEqual([
      ['sow-them'],
      ['sl-them'],
      ['bc-them'],
      ['cr-them'],
      ['co-them'],
    ])
    const json = JSON.stringify(theirs)
    for (const mine of ['Cleanup after rough-in.', 'Two more circuits for the added chairs.', '48600', 'Hill Country Clinic', 'Rough-in', '18600']) expect(json).not.toContain(mine)
  })
})

describe('the job’s work on its awarded trades, as the trade may read it (P5c-1)', () => {
  const slice = tradePortalSlice(workRows(), ME)

  it('reads its submittals with their rounds and holds, never who of ours recorded a round or the email that carried it', () => {
    expect(slice.submittals.map((x) => [x.id, x.number, x.title])).toEqual([['sub-me', '26 24 16-01', 'Panelboards']])
    expect(slice.submittalHolds).toEqual([{ submittal_id: 'sub-me', scope_item_id: 'si-8' }])
    expect(slice.submittalRounds.map((r) => [r.id, r.answer, r.answer_note])).toEqual([['sr-me-1', 'revise', 'Use the 42-circuit panel.']])
    expect(Object.keys(slice.submittalRounds[0] ?? {})).not.toEqual(expect.arrayContaining(['recorded_by']))
  })

  it('reads the RFIs on its trade with whether it asked, never their cost, change order or who asked, nor one on our own work', () => {
    expect(slice.rfis.map((r) => [r.id, r.mine, r.answer_text])).toEqual([['rfi-me', true, 'Recessed.']])
    expect(slice.rfiHolds).toEqual([{ rfi_id: 'rfi-me', scope_item_id: 'si-8' }])
    for (const f of ['cost', 'change_order_id', 'asked_by_company_id', 'recorded_by', 'email_send_log_id']) expect(Object.keys(slice.rfis[0] ?? {})).not.toContain(f)
  })

  it('reads its punch items, never one taken off or who added it', () => {
    expect(slice.punch.map((x) => [x.id, x.text, x.where_on])).toEqual([['pu-me', 'Cover plate missing in exam room 2.', 'Exam 2']])
    expect(Object.keys(slice.punch[0] ?? {})).not.toContain('added_by')
  })

  it('reads its draws with their lines, and each line’s newest report only', () => {
    expect(slice.draws.map((d) => [d.id, d.status, d.net, d.waiver])).toEqual([['dr-me-1', 'paid', 18000, 'conditional']])
    expect(Object.keys(slice.draws[0] ?? {})).not.toContain('recorded_by')
    expect(slice.drawLines).toEqual([{ draw_id: 'dr-me-1', sow_line_id: 'sl-1', to_pct: 60, stored: 0, we_see: null }])
    expect(slice.lineReports).toEqual([{ sow_line_id: 'sl-1', pct: 70, reported_on: '2026-10-08', seq: 5 }])
  })

  it('reads a change order sent to it with the words it signs and its part, never its price', () => {
    expect(slice.changeSends).toEqual([{ change_order_id: 'co-sent', sow_id: 'sow-me', sent_on: '2026-10-05', signed_on: '2026-10-06', sow_line_id: 'sl-co' }])
    expect(slice.changeOrders.find((o) => o.id === 'co-sent')).toEqual({
      id: 'co-sent',
      number: 4,
      status: 'signed',
      sent_on: '2026-10-05',
      answered_on: '2026-10-06',
      cost: 900,
      package_id: 'pkg-job',
      reason: 'owner',
      description: 'Two outlets in exam room 4.',
    })
  })

  it('reads none of the job’s work on a trade it was only asked to quote, or that went to another company', () => {
    const asked = tradePortalSlice({ ...workRows(), packages: workRows().packages.map((p) => (p.id === 'pkg-job' ? { ...p, awarded_invite_id: null } : p)) }, ME)
    expect([asked.submittals, asked.rfis, asked.punch]).toEqual([[], [], []])
    const theirs = tradePortalSlice(workRows(), THEM)
    expect([theirs.submittals, theirs.rfis, theirs.punch, theirs.draws.map((d) => d.id)]).toEqual([[], [], [], ['dr-them-1']])
    expect(JSON.stringify(theirs)).not.toContain('Cover plate missing')
  })
})

describe('the changes it was told of, until it presses We saw it (punch list #494, PR 5c)', () => {
  const NEVER_TOLD = { toldBy: 'u-office-who-told', log: 'log-row-of-the-tell', otherAnswer: 'ANOTHER-COMPANY-ANSWER-7781', rfiCost: '918273645' }
  const told = (): TradePortalRows => ({
    ...workRows(),
    changeReceipts: [
      { id: 'rc-co', project_id: 'proj-3', company_id: ME, change_kind: 'change_order_signed', change_id: 'co-sent', told_on: '2026-10-07', told_by: NEVER_TOLD.toldBy, email_send_log_id: NEVER_TOLD.log, seen_at: null, seen_by: null },
      { id: 'rc-rfi', project_id: 'proj-3', company_id: ME, change_kind: 'rfi_answered', change_id: 'rfi-held', told_on: '2026-10-08', told_by: NEVER_TOLD.toldBy, email_send_log_id: NEVER_TOLD.log, seen_at: null, seen_by: null },
      // Pressed already, a change order never sent to it, an RFI with no answer, another company's, and one on a job that is not its own.
      { id: 'rc-seen', project_id: 'proj-3', company_id: ME, change_kind: 'rfi_answered', change_id: 'rfi-held', told_on: '2026-10-01', seen_at: '2026-10-02T15:00:00Z' },
      { id: 'rc-not-sent', project_id: 'proj-3', company_id: ME, change_kind: 'change_order_signed', change_id: 'co-me', told_on: '2026-10-07', seen_at: null },
      { id: 'rc-open', project_id: 'proj-3', company_id: ME, change_kind: 'rfi_answered', change_id: 'rfi-open', told_on: '2026-10-07', seen_at: null },
      { id: 'rc-them', project_id: 'proj-3', company_id: THEM, change_kind: 'rfi_answered', change_id: 'rfi-theirs', told_on: '2026-10-07', seen_at: null },
      { id: 'rc-elsewhere', project_id: 'proj-OTHER', company_id: ME, change_kind: 'rfi_answered', change_id: 'rfi-elsewhere', told_on: '2026-10-07', seen_at: null },
    ],
    changeRfis: [
      // Asked by another trade, and it held this company's work: read by id, never by its trade.
      { id: 'rfi-held', project_id: 'proj-3', number: 7, question: 'Does the soffit drop at grid C?', answer_text: 'Yes. It drops 8 inches.', cost: Number(NEVER_TOLD.rfiCost), answered_by: NEVER_TOLD.toldBy },
      { id: 'rfi-open', project_id: 'proj-3', number: 8, question: 'Which finish?', answer_text: null },
      { id: 'rfi-theirs', project_id: 'proj-3', number: 9, question: 'Theirs', answer_text: NEVER_TOLD.otherAnswer },
      { id: 'rfi-elsewhere', project_id: 'proj-OTHER', number: 1, question: 'Elsewhere', answer_text: NEVER_TOLD.otherAnswer },
    ],
  })

  it('reads each with its number and the words its email carried, never who told it or the email’s row', () => {
    const slice = tradePortalSlice(told(), ME)
    expect(slice.changeReceipts).toEqual([
      { id: 'rc-co', project_id: 'proj-3', change_kind: 'change_order_signed', change_id: 'co-sent', told_on: '2026-10-07', number: 4, text: 'Two outlets in exam room 4.', answer: '' },
      { id: 'rc-rfi', project_id: 'proj-3', change_kind: 'rfi_answered', change_id: 'rfi-held', told_on: '2026-10-08', number: 7, text: 'Does the soffit drop at grid C?', answer: 'Yes. It drops 8 inches.' },
    ])
    const json = JSON.stringify(slice.changeReceipts)
    for (const never of Object.values(NEVER_TOLD)) expect(json).not.toContain(never)
  })

  it('leaves out one it pressed, a change order never sent to it, an open RFI, another company’s and another job’s', () => {
    const ids = tradePortalSlice(told(), ME).changeReceipts.map((r) => r.id)
    expect(ids).toEqual(['rc-co', 'rc-rfi'])
    expect(tradePortalSlice(told(), THEM).changeReceipts).toEqual([])
  })

  it('is none for a caller that read none', () => {
    expect(tradePortalSlice(workRows(), ME).changeReceipts).toEqual([])
  })
})
