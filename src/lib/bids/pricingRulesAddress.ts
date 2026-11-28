/**
 * The address that opens Pricing rules (v2.8781): `/bids?tab=bid-board&rules=1`. The window is mounted on the Bid
 * Board, which has no press for it since v2.8781. The Scores tab's **Open Pricing rules** goes to this address
 * (`HURDLE_TARGET_HREF`), and so does anyone who kept it. The board opens the window and drops the flag, so a reload
 * or a Back does not open it again.
 *
 * Pure: the page's search string in, whether to open and the search to keep out.
 */
export const PRICING_RULES_FLAG = 'rules'

export function pricingRulesFlagIn(search: string): { open: boolean; /** The search without the flag, with its `?`, or empty. */ rest: string } {
  const params = new URLSearchParams(search)
  if (params.get(PRICING_RULES_FLAG) !== '1') return { open: false, rest: search }
  params.delete(PRICING_RULES_FLAG)
  const rest = params.toString()
  return { open: true, rest: rest ? `?${rest}` : '' }
}
