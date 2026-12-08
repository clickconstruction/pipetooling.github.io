/**
 * The Bids → Estimates change-order bridge: the confirm sheet's reading of the cost text and the draft it creates.
 * The rules live in `supabase/functions/_shared/changeOrderBridge.ts`, where the dev seat's `plan_change_order`
 * reads them too.
 */
export {
  BRIDGED_CONTRACT_NOTE_PREFIX,
  BRIDGED_COST_NOTE_PREFIX,
  BRIDGED_NET_CHANGE_LINE_LABEL,
  bridgedChangeOrderRow,
  bridgedChangeOrderTitle,
  bridgedCostImpactText,
  buildBridgedChangeOrderDraft,
  contractSummaryNote,
  describeCostImpactReadout,
  describeCostLinesReadout,
  formNetChangeCents,
  formatSignedDollars,
  parseCostImpact,
  sanitizeSignedMoneyTyping,
  signedMoneyToCents,
} from '../../../supabase/functions/_shared/changeOrderBridge'
export type { BridgedChangeOrderBid, BridgedChangeOrderDraft, BridgedChangeOrderForm, BridgedChangeOrderRow } from '../../../supabase/functions/_shared/changeOrderBridge'
