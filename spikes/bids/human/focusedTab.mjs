// The spike reuses Bids' native data hooks, tab props and popup providers.
// Only the preview bundle gets these guards. Fail the build if the upstream
// layout moves, rather than silently reverting to the entire page.
export function focusedTab(code, id) {
  if (
    !/\/src\/(pages\/Bids|components\/bids\/Bids(Counts|Pricing|Takeoff)Tab)\.tsx$/.test(
      id,
    )
  )
    return
  const prelude = 'const inBidDialog = !!window.frameElement?.bidPreview;\n'
  if (id.endsWith('/pages/Bids.tsx')) {
    const start = code.indexOf('<div style={{ marginBottom: wideBidsHeader')
    const end = code.indexOf('<BidPlansPanel', start)
    const header = code.slice(start, end)
    if (
      start < 0 ||
      end < 0 ||
      !header.includes('{bidsBoardTabsStrip}') ||
      !header.includes('ariaLabel="Bid detail tabs"') ||
      !code.includes('function closeSharedBidAndClearUrl() {')
    )
      throw new Error(
        'Check the native Bids header and close handler in the spike',
      )
    return (
      prelude +
      (
        code.slice(0, start) +
        '{!inBidDialog && <>' +
        header +
        '</>}' +
        code.slice(end)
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
  // The modal owns the single close button. Leave nested editors alone.
  const close =
    /<button\s+type="button"\s+onClick=\{onClose\}\s+title="Close"\s+aria-label="Close"\s+style=\{bidDetailClose(?:X|FloatMobile)Style\}\s*>\s*×\s*<\/button>/g
  if (code.match(close)?.length !== 2)
    throw new Error('Check detail close buttons in ' + id)
  return prelude + code.replace(close, 'inBidDialog ? null : $&')
}
