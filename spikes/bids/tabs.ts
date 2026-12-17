// Board shortcuts are a subset of the native bid-detail tabs.
const nativeTools = [
  'Counts',
  'Takeoffs',
  'Labor',
  'Pricing',
  'Cover Letter',
] as const
export const bidTabs = [
  ...nativeTools,
  'Submittals',
  'RFI',
  'Change Order',
  'Lien Release',
] as const
// Plans is a read-only document viewer, separate from the editor router.
export const tools = ['Plans', ...nativeTools] as const
export const views = ['Plans', ...bidTabs] as const
export type View = (typeof views)[number]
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
