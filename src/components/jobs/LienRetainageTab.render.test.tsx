// @vitest-environment jsdom
/**
 * Render smoke for the Lien window's Retainage tab (punch list #486): the three states of the drawing, each line a
 * value in its column, the doors by their keys, and no door where the kernel offers none.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import LienRetainageTab from './LienRetainageTab'
import { buildLienRetainageTab, type LienRetainageTabInput } from '../../lib/jobs/lienRetainageTab'

afterEach(cleanup)

// Every name, number and day here is made up.
const base: LienRetainageTabInput = { todayYmd: '2026-12-03', contractEndedOn: '2026-11-13', held: 4180, goesTo: 'The owner and ZZ Test Builder', pile: 'awaiting', hasGc: true, canOpenDesk: true, onDesk: true, fromDeskRow: true, canEditJob: true }
const draw = (over: Partial<LienRetainageTabInput> = {}) => {
  const onDoor = vi.fn()
  render(<LienRetainageTab tab={buildLienRetainageTab({ ...base, ...over })} isMobile={false} onDoor={onDoor} />)
  return onDoor
}
const q = (sel: string) => document.querySelector<HTMLElement>(sel)
const all = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel))

describe('LienRetainageTab', () => {
  it('a notice still to send: the standing line, the values, the next line, one door to the desk and the grey note', () => {
    const onDoor = draw()
    expect(q('[data-lien-retainage-tab]')!.getAttribute('data-lien-retainage-tab')).toBe('to_send')
    expect(q('[data-lien-retainage-standing]')!.textContent).toBe('The retainage notice is drafted. It waits for approval.')
    expect(all('[data-lien-retainage-line]').map((l) => [l.getAttribute('data-lien-retainage-line'), l.textContent])).toEqual([
      ['ended', 'Nov 13'],
      ['deadline', 'Dec 14'],
      ['left', '11 days'],
      ['held', '$4,180.00'],
      ['to', 'The owner and ZZ Test Builder'],
    ])
    expect(q('[data-lien-retainage-next]')!.textContent).toContain('the leader approves it')
    expect(all('[data-lien-retainage-door]').map((d) => d.textContent)).toEqual(['Open it on the Lien desk ›'])
    expect(q('[data-lien-retainage-note]')!.textContent).toContain('This tab reads it.')
    fireEvent.click(q('[data-lien-retainage-door="desk"]')!)
    expect(onDoor).toHaveBeenCalledWith('desk')
  })

  it('a mailed notice: its copies, nothing waiting, and the door to the page as it was mailed first', () => {
    const onDoor = draw({ mailed: { ymd: '2026-12-02', copies: [{ who: 'Owner of record', line: 'Certified mail ending 4417' }], hasPage: true } })
    expect(q('[data-lien-retainage-standing]')!.textContent).toBe('The retainage notice was mailed Dec 2.')
    expect(q('[data-lien-retainage-line="copy:0"]')!.textContent).toBe('Certified mail ending 4417')
    expect(q('[data-lien-retainage-next]')!.textContent).toBe('Nothing waiting on this notice.')
    expect(all('[data-lien-retainage-door]').map((d) => d.getAttribute('data-lien-retainage-door'))).toEqual(['page', 'desk'])
    expect(q('[data-lien-retainage-note]')).toBeNull()
    fireEvent.click(q('[data-lien-retainage-door="page"]')!)
    expect(onDoor).toHaveBeenCalledWith('page')
  })

  it('a job with no retainage on record says so, with the day’s door for the office and none for anyone else', () => {
    const onDoor = draw({ contractEndedOn: null })
    expect(q('[data-lien-retainage-standing]')!.textContent).toBe('No retainage is recorded on this job.')
    expect(all('[data-lien-retainage-line]')).toEqual([])
    fireEvent.click(q('[data-lien-retainage-door="contract_end"]')!)
    expect(onDoor).toHaveBeenCalledWith('contract_end')
    cleanup()
    draw({ contractEndedOn: null, canEditJob: false })
    expect(all('[data-lien-retainage-door]')).toEqual([])
  })

  it('off the desk’s list the tab draws the Edit Job door its state calls for, and never the desk’s (finding 873)', () => {
    const held = draw({ pile: null, fromDeskRow: false, onDesk: false, held: 0 })
    expect(all('[data-lien-retainage-door]').map((d) => [d.getAttribute('data-lien-retainage-door'), d.textContent])).toEqual([['held', 'Set the retainage held ›']])
    expect(q('[data-lien-retainage-next]')!.textContent).toBe('Next: record the retainage held. The Lien desk lists this job once it is recorded.')
    fireEvent.click(q('[data-lien-retainage-door="held"]')!)
    expect(held).toHaveBeenCalledWith('held')
    cleanup()
    const gc = draw({ pile: null, fromDeskRow: false, onDesk: false, contractEndedOn: null, hasGc: false, goesTo: '' })
    expect(all('[data-lien-retainage-door]').map((d) => d.textContent)).toEqual(['Add the general contractor ›'])
    expect(q('[data-lien-retainage-next]')!.textContent).toContain('This job has no general contractor over it.')
    fireEvent.click(q('[data-lien-retainage-door="gc"]')!)
    expect(gc).toHaveBeenCalledWith('gc')
  })
})
