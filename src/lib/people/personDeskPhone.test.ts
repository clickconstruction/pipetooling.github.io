import { describe, expect, it } from 'vitest'
import { PERSON_DESK_LINK_PRESS_MARK, PERSON_DESK_MARK, personDeskThumbCss } from './personDeskPhone'
import { phoneThumbPressesCss } from '../phonePress'

describe('a person’s sheet on a phone (finding 583)', () => {
  const css = personDeskThumbCss()

  it('takes the app’s one rule for a shell, under the sheet’s own mark', () => {
    expect(PERSON_DESK_MARK).toBe('data-person-desk')
    expect(css.startsWith(phoneThumbPressesCss('[data-person-desk]'))).toBe(true)
    expect(css).toContain('[data-person-desk] button { min-height: 44px !important; }')
    expect(css).toContain('[data-person-desk] select { box-sizing: border-box; height: 44px !important; }')
  })

  it('a link drawn as a button stands 44 px too, and keeps no margin lent to a link drawn as words', () => {
    expect(PERSON_DESK_LINK_PRESS_MARK).toBe('data-desk-press')
    expect(css).toContain('[data-person-desk] a[href][data-desk-press] { box-sizing: border-box; min-height: 44px; margin-top: 0; margin-bottom: 0; }')
  })

  it('every rule is a phone’s alone: nothing changes at a desk', () => {
    const outside = css.replace(/@media \(max-width: 640px\) \{(?:[^{}]|\{[^{}]*\})*\}/g, '').trim()
    expect(outside).toBe('')
  })
})
