// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { openWindowTitle } from './readPage'

const shown = () => true

afterEach(() => {
  document.body.innerHTML = ''
})

describe('openWindowTitle', () => {
  it('answers null with no window open', () => {
    document.body.innerHTML = '<main><h1>Jobs</h1></main>'
    expect(openWindowTitle(document, shown)).toBeNull()
  })

  it('reads the label of the window on top', () => {
    document.body.innerHTML = `
      <div role="dialog" aria-modal="true" aria-labelledby="a"><h2 id="a">Edit Job</h2></div>
      <div role="dialog" aria-modal="true" aria-labelledby="b"><h2 id="b">  Pick the
        GC </h2></div>`
    expect(openWindowTitle(document, shown)).toBe('Pick the GC')
  })

  it('falls back to aria-label, then to the first heading', () => {
    document.body.innerHTML = '<div aria-modal="true" aria-label="Add a photo"></div>'
    expect(openWindowTitle(document, shown)).toBe('Add a photo')
    document.body.innerHTML = '<div role="dialog"><h3>Sign the tailgate sheet</h3></div>'
    expect(openWindowTitle(document, shown)).toBe('Sign the tailgate sheet')
  })

  it('says so when a window has no title', () => {
    document.body.innerHTML = '<div role="dialog"><p>Body</p></div>'
    expect(openWindowTitle(document, shown)).toBe('A window with no title')
  })

  it('never counts the box’s own window', () => {
    document.body.innerHTML = `
      <div role="dialog" aria-labelledby="a"><h2 id="a">Edit Job</h2></div>
      <div data-tell-the-dev><div role="dialog" aria-label="Tell the dev"></div></div>`
    expect(openWindowTitle(document, shown)).toBe('Edit Job')
  })

  it('skips a window that is not drawn', () => {
    document.body.innerHTML = '<div role="dialog" aria-label="Hidden one"></div>'
    expect(openWindowTitle(document, () => false)).toBeNull()
  })
})

describe('openWindowTitle, the tab a window stands on (finding 512)', () => {
  // A note written over a job's window on its Documents tab named the page behind it and the window, not the tab.
  it('adds the tab that is lit to the window’s title', () => {
    document.body.innerHTML = `
      <div role="dialog" aria-modal="true" aria-labelledby="t"><h2 id="t">JP1042 Oak Hollow C</h2>
        <div role="tablist">
          <button role="tab" aria-selected="false">Job</button>
          <button role="tab" aria-selected="true"> Documents </button>
          <button role="tab" aria-selected="false">Costs</button>
        </div>
      </div>`
    expect(openWindowTitle(document, shown)).toBe('JP1042 Oak Hollow C, Documents tab')
  })

  it('reads the window’s own row first, and a tab’s label over its words', () => {
    document.body.innerHTML = `
      <div role="dialog" aria-label="Edit Job">
        <div role="tablist"><button role="tab" aria-selected="true" aria-label="Billing">Billing 3</button></div>
        <section><div role="tablist"><button role="tab" aria-selected="true">Paid</button></div></section>
      </div>`
    expect(openWindowTitle(document, shown)).toBe('Edit Job, Billing tab')
  })

  it('a window with no tabs, or with none lit, keeps its title alone', () => {
    document.body.innerHTML = '<div role="dialog" aria-label="Add a photo"><div role="tablist"><button role="tab" aria-selected="false">One</button></div></div>'
    expect(openWindowTitle(document, shown)).toBe('Add a photo')
  })

  it('takes no tab from the page behind, from a window under the top one, or from a window inside it', () => {
    document.body.innerHTML = `
      <main><div role="tablist"><button role="tab" aria-selected="true">Stages</button></div></main>
      <div role="dialog" aria-label="Edit Job"><div role="tablist"><button role="tab" aria-selected="true">Costs</button></div></div>
      <div role="dialog" aria-label="Pick the GC">
        <div role="dialog" data-tell-the-dev><div role="tablist"><button role="tab" aria-selected="true">Notes</button></div></div>
      </div>`
    expect(openWindowTitle(document, shown)).toBe('Pick the GC')
  })

  it('a lit tab that is not drawn is not the one they stand on', () => {
    document.body.innerHTML = `
      <div role="dialog" aria-label="Edit Job"><div role="tablist">
        <button role="tab" aria-selected="true" data-hidden>Phone row</button>
        <button role="tab" aria-selected="true">Documents</button>
      </div></div>`
    expect(openWindowTitle(document, (el) => !el.hasAttribute('data-hidden'))).toBe('Edit Job, Documents tab')
  })
})

