// The spike reuses Bids' native data hooks, tab props and popup providers.
// Only the preview bundle gets these guards. Fail the build if the upstream
// layout moves, rather than silently reverting to the entire page.
export function focusedTab(code, id) {
  if (
    !/\/src\/(pages\/Bids|components\/bids\/Bid(s(Counts|Pricing|Takeoff|Labor|CoverLetter|Submittals)|Rfi|ChangeOrder|LienRelease)Tab)\.tsx$/.test(
      id,
    )
  )
    return
  const prelude = 'const inBidDialog = !!window.frameElement?.bidPreview;\n'
  if (id.endsWith('/pages/Bids.tsx')) {
    const start = code.indexOf('<div style={{ marginBottom: wideBidsHeader')
    const end = code.indexOf('<BidPlansPanel', start)
    const narrow = '{bidsBoardTabsStrip}\n          </>'
    const plans =
      '<BidPlansButton bid={plansBid} onOpen={() => setPlansPanelOpen(true)} />'
    const header = code.slice(start, end)
    if (
      start < 0 ||
      end < 0 ||
      !code.includes('const headerHasNewBid = showHeaderNewBidButton(') ||
      !header.includes(narrow) ||
      !header.includes(plans) ||
      !header.includes('ariaLabel="Bid detail tabs"') ||
      !code.includes('function closeSharedBidAndClearUrl() {')
    )
      throw new Error(
        'Check the native Bids header and close handler in the spike',
      )
    return (
      "import { HumanModeSwitch } from '../../spikes/bids/BidMode'\n" +
      prelude +
      (
        code.slice(0, start) +
        '{!inBidDialog && <>' +
        header
          .replace(
            narrow,
            `<div style={{display:'flex',alignItems:'center',gap:8}}>
          <div style={{minWidth:0,flex:1}}>{bidsBoardTabsStrip}</div>
          <HumanModeSwitch />
        </div></>`,
          )
          .replace(plans, '$&{wideBidsHeader && <HumanModeSwitch />}') +
        '</>}' +
        code.slice(end)
      )
        // The spike omits the app bar that normally owns New Bid on phones.
        .replace(
          'const headerHasNewBid = showHeaderNewBidButton(',
          'const headerHasNewBid = false && showHeaderNewBidButton(',
        )
        .replace(
          'function closeSharedBidAndClearUrl() {',
          '$&\n    if (inBidDialog) return window.frameElement.bidPreview.back()',
        )
        .replace(
          'if (loading) {\n    return (\n      <div style={{ padding:',
          'if (loading || (inBidDialog && !plansBid && !error)) {\n    return (\n      <div style={{ padding:',
        )
    )
  }
  // Local updates need no network debounce. Otherwise closing a dialog
  // right after typing drops the last 0.8–1.5 seconds of the draft.
  const delay = id.endsWith('/BidsLaborTab.tsx')
    ? 1500
    : id.endsWith('/BidsCoverLetterTab.tsx')
      ? 800
      : null
  if (delay) {
    const timer = '}, ' + delay + ')'
    if (!code.includes(timer)) throw new Error('Check native autosave in ' + id)
    code = code.replaceAll(timer, '}, inBidDialog ? 0 : ' + delay + ')')
  }
  // The modal owns the single close button. Leave nested editors alone.
  const close =
    /<button\s+type="button"\s+onClick=\{onClose\}\s+title="Close"\s+aria-label="Close"\s+style=\{bidDetailClose(?:X|FloatMobile)Style\}\s*>\s*×\s*<\/button>/g
  if (
    code.match(close)?.length !==
    (id.endsWith('/BidsSubmittalsTab.tsx') ? 1 : 2)
  )
    throw new Error('Check detail close buttons in ' + id)
  return prelude + code.replace(close, 'inBidDialog ? null : $&')
}
