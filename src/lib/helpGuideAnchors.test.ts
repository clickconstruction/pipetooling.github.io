// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { applyHeadingAnchors, guideLanding, headingAnchor, headingWithAnchor, helpGuideHref, repeatedHeadings } from './helpGuideAnchors'

describe('helpGuideAnchors (v2.3594)', () => {
  it('turns a heading into a stable anchor, section signs included', () => {
    expect(headingAnchor('The § 53.056 notice')).toBe('the-s-53-056-notice')
    expect(headingAnchor('Interest: Prompt Payment')).toBe('interest-prompt-payment')
    expect(headingAnchor("Attorney's fees need presentment")).toBe('attorney-s-fees-need-presentment')
    expect(headingAnchor('Releases & waivers')).toBe('releases-and-waivers')
    expect(headingAnchor('  ')).toBe('')
  })

  it('builds the guide address with and without an anchor', () => {
    expect(helpGuideHref('texas-lien-rules-the-app-follows', 'The § 53.056 notice')).toBe('/help?g=texas-lien-rules-the-app-follows#the-s-53-056-notice')
    expect(helpGuideHref('texas-lien-rules-the-app-follows')).toBe('/help?g=texas-lien-rules-the-app-follows')
    expect(helpGuideHref('x', '')).toBe('/help?g=x')
    expect(helpGuideHref('x', null, 'legend')).toBe('/help?g=x&via=legend')
    expect(helpGuideHref('texas-lien-rules-the-app-follows', 'The § 53.056 notice', 'error')).toBe('/help?g=texas-lien-rules-the-app-follows&via=error#the-s-53-056-notice')
  })

  it('stamps ids on h2 and h3, numbering repeats', () => {
    const root = document.createElement('div')
    root.innerHTML = '<h2>The month rule</h2><p>a</p><h3>Delivery</h3><h2>Delivery</h2><h2></h2>'
    expect(applyHeadingAnchors(root)).toEqual(['the-month-rule', 'delivery', 'delivery-2'])
    expect(root.querySelector('h3')?.id).toBe('delivery')
    expect(root.querySelectorAll('h2')[1]?.id).toBe('delivery-2')
  })

  it('names a heading a guide writes twice, at either level and whatever its case or punctuation (v2.6339)', () => {
    // The shape a squashed stack leaves: the whole section again, word for word.
    const body = ['Intro.', '', '## Add a file', 'Press it.', '### Sizes', 'Small.', '', '## Add a file', 'Press it.', '### SIZES!', 'Small.', ''].join('\n')
    expect(repeatedHeadings(body)).toEqual(['Add a file', 'SIZES!'])
  })

  it('passes a guide with one of each heading; h1, h4 and a heading with no letters are no anchors', () => {
    const body = ['# Page', '## One', '### Two', '#### Two', '#### Two', '## ?', '## ?!', ''].join('\n')
    expect(repeatedHeadings(body)).toEqual([])
  })
})

describe('headingWithAnchor (finding 1091)', () => {
  it('finds the stamped heading by its anchor, the second of a repeated one included, and nothing for no match', () => {
    const root = document.createElement('div')
    root.innerHTML = '<h2>The month rule</h2><p id="the-month-rule-2">not a heading</p><h3>The month rule</h3>'
    applyHeadingAnchors(root)
    expect(headingWithAnchor(root, 'the-month-rule')?.tagName).toBe('H2')
    expect(headingWithAnchor(root, 'the-month-rule-2')?.tagName).toBe('H3')
    expect(headingWithAnchor(root, 'no-such-heading')).toBeNull()
    expect(headingWithAnchor(root, '')).toBeNull()
  })
})

describe('guideLanding (following finding 1091)', () => {
  const opened = { heading: false, firstDraw: false, sameGuide: false, topAboveView: true }

  it('a heading the address names wins, on the first draw too', () => {
    expect(guideLanding({ ...opened, heading: true })).toBe('heading')
    expect(guideLanding({ ...opened, heading: true, firstDraw: true })).toBe('heading')
    expect(guideLanding({ ...opened, heading: true, sameGuide: true })).toBe('heading')
  })

  it('a guide opened with no heading starts at its top when the reader is below it', () => {
    expect(guideLanding(opened)).toBe('top')
  })

  it('stays put when the top is already in view, on the first draw, and on a redraw of the same guide', () => {
    expect(guideLanding({ ...opened, topAboveView: false })).toBe('stay')
    expect(guideLanding({ ...opened, firstDraw: true })).toBe('stay')
    expect(guideLanding({ ...opened, sameGuide: true })).toBe('stay')
  })
})
