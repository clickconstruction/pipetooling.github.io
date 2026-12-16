/**
 * FD-0095: a stylesheet from another host must not hold the page. A plain `<link rel="stylesheet">` stops the
 * browser drawing and running scripts until its host answers, so a font host that took the request and never
 * answered left a phone white with the app's own script loaded and waiting. `index.html` loads each such sheet
 * behind the page. This holds every page the build makes an entry of to that, on every PR; the same thing in a
 * real browser at phone width is `e2e/stalled-sheet.spec.ts`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Turns the loaded sheet on. Never `this.media = 'all'`: Safari asks for the sheet again when the tag's own media
 * changes, and that second ask holds the page as a plain link does (seen on iOS 26.4, 2026-12-15).
 */
const TURN_ON = "this.sheet.media.mediaText='all'"

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
const tags = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? []
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null
const isOutside = (url: string | null) => /^(https?:)?\/\//.test(url ?? '')

const outsideSheets = (html: string) => tags(html, 'link').filter((tag) => /\bstylesheet\b/.test(attr(tag, 'rel') ?? '') && isOutside(attr(tag, 'href')))
const holdsThePage = (tag: string) => attr(tag, 'media') !== 'print' || attr(tag, 'onload') !== TURN_ON

describe('a stylesheet from another host never holds the page', () => {
  it('index.html loads each one behind the page', () => {
    const sheets = outsideSheets(read('index.html'))
    // The two font sheets and the icons. With none found, the reading below would prove nothing.
    expect(sheets.length).toBe(3)
    expect(sheets.filter(holdsThePage)).toEqual([])
  })

  it('show.html, a customer’s page on a weak signal, asks for none', () => {
    expect(outsideSheets(read('show.html'))).toEqual([])
  })

  it('no page waits for a script from another host', () => {
    for (const file of ['index.html', 'show.html']) {
      expect(tags(read(file), 'script').filter((tag) => isOutside(attr(tag, 'src')))).toEqual([])
    }
  })

  it('refuses a plain link and the swap that Safari loads twice', () => {
    const href = 'href="https://fonts.example.com/a.css"'
    expect(holdsThePage(`<link rel="stylesheet" ${href} />`)).toBe(true)
    expect(holdsThePage(`<link rel="stylesheet" ${href} media="print" />`)).toBe(true)
    expect(holdsThePage(`<link rel="stylesheet" ${href} media="print" onload="this.media='all'" />`)).toBe(true)
    expect(holdsThePage(`<link rel="stylesheet" ${href} media="print" onload="${TURN_ON}" />`)).toBe(false)
  })
})
