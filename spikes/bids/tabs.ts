// Board shortcuts are a subset of the native bid-detail tabs.
export const tools = [
  'Counts',
  'Takeoffs',
  'Labor',
  'Pricing',
  'Cover Letter',
] as const
export const bidTabs = [
  ...tools,
  'Submittals',
  'RFI',
  'Change Order',
  'Lien Release',
] as const
export type Tool = (typeof tools)[number]
export type BidTab = (typeof bidTabs)[number]
export function tabKey(tab: BidTab) {
  return tab.toLowerCase().replace(' ', '-')
}
export function tabFromKey(key: string | null) {
  return bidTabs.find((tab) => tabKey(tab) === key)
}
export function tabPath(tab: BidTab, bidId: string) {
  return '/bids?' + new URLSearchParams({ tab: tabKey(tab), bidId })
}
