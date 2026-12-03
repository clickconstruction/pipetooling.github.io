// @vitest-environment jsdom
/**
 * A press drawn as an icon (v2.9294): what it says to a screen reader, the label it hangs on hover, a dead
 * press, a filled one and the stacked look a phone draws.
 */
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IconPress } from './IconPress'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { EditPencilIcon } from './icons/LibraryRowIcons'

afterEach(() => cleanup())

const tipOf = (press: HTMLElement) => press.querySelector('.iconPressTip')

describe('IconPress', () => {
  it('is a real button whose name is its label, with the label ready to hang under it', () => {
    const onClick = vi.fn()
    render(<IconPress icon={<EditPencilIcon />} label="Edit" onClick={onClick} />)
    const press = screen.getByRole('button', { name: 'Edit' })
    expect(press.tagName).toBe('BUTTON')
    expect(press.getAttribute('type')).toBe('button')
    expect(press.className).toBe('iconPress')
    expect(tipOf(press)!.textContent).toBe('Edit')
    // The name never rides on the native title, which a keyboard never shows.
    expect(press.hasAttribute('title')).toBe(false)
    // The drawing says nothing of its own.
    expect(press.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(press.hasAttribute('data-stacked')).toBe(false)
    fireEvent.click(press)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('takes a fuller name for a screen reader and passes a button’s own attributes through', () => {
    render(<IconPress icon={<EditPencilIcon />} label="View" aria-label="View ZZ Test paper" id="zz-view" aria-expanded={false} aria-controls="zz-region" data-zz-press="p1" className="zzOwn" />)
    const press = screen.getByRole('button', { name: 'View ZZ Test paper' })
    expect(tipOf(press)!.textContent).toBe('View')
    expect(press.id).toBe('zz-view')
    expect(press.getAttribute('aria-expanded')).toBe('false')
    expect(press.getAttribute('aria-controls')).toBe('zz-region')
    expect(press.getAttribute('data-zz-press')).toBe('p1')
    expect(press.className).toBe('iconPress zzOwn')
  })

  it('reads a hint as the press’s description and hangs it under the name', () => {
    render(<IconPress icon={<EditPencilIcon />} label="Preview" hint="Open a full-page preview in a new tab" />)
    const press = screen.getByRole('button', { name: 'Preview' })
    const hint = press.querySelector('.iconPressTipHint')!
    expect(hint.textContent).toBe('Open a full-page preview in a new tab')
    expect(press.getAttribute('aria-describedby')).toBe(hint.id)
    expect(tipOf(press)!.contains(hint)).toBe(true)
  })

  it('a dead press cannot be pressed and still says why', () => {
    const onClick = vi.fn()
    render(<IconPress icon={<EditPencilIcon />} label="Preview" hint="Add a library body to enable preview" disabled onClick={onClick} />)
    const press = screen.getByRole('button', { name: 'Preview' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    fireEvent.click(press)
    expect(onClick).not.toHaveBeenCalled()
    expect(document.getElementById(press.getAttribute('aria-describedby')!)!.textContent).toBe('Add a library body to enable preview')
  })

  it('a filled press wears its fill under white, and the dead pair when it is dead', () => {
    const { rerender } = render(<IconPress icon={<EditPencilIcon />} label="Load into form" filled="#7c3aed" />)
    const press = () => screen.getByRole('button', { name: 'Load into form' })
    expect(press().hasAttribute('data-filled')).toBe(true)
    expect(press().style.background).toBe('rgb(124, 58, 237)')
    expect(press().style.color).toBe('rgb(255, 255, 255)')
    rerender(<IconPress icon={<EditPencilIcon />} label="Load into form" filled="#7c3aed" disabled />)
    expect(press().style.background).toBe(DEAD_PRESS_FILL)
    expect(press().style.color).toBe(DEAD_PRESS_TEXT)
  })

  it('stacked, the icon stands over its word and the label is drawn only when it says more', () => {
    render(
      <>
        <IconPress stacked icon={<EditPencilIcon />} label="Edit" />
        <IconPress stacked icon={<EditPencilIcon />} label="Make a copy" word="Copy" aria-label="Make a copy of ZZ Test paper" />
      </>,
    )
    const edit = screen.getByRole('button', { name: 'Edit' })
    expect(edit.hasAttribute('data-stacked')).toBe(true)
    expect(edit.querySelector('.iconPressWord')!.textContent).toBe('Edit')
    expect(tipOf(edit)).toBeNull()
    expect(edit.textContent).toBe('Edit')
    // A shorter word under the icon: the screen reader keeps the whole name, and so does the hover label.
    const copy = screen.getByRole('button', { name: 'Make a copy of ZZ Test paper' })
    expect(copy.querySelector('.iconPressWord')!.textContent).toBe('Copy')
    expect(tipOf(copy)!.textContent).toBe('Make a copy')
  })

  it('the stylesheet opens the label on hover and on keyboard focus, in the theme’s own colours', () => {
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toContain('.iconPress:focus-visible > .iconPressTip {\n  display: block;')
    expect(css).toMatch(/@media \(hover: hover\) \{\s*\.iconPress:hover > \.iconPressTip \{\s*display: block;/)
    const tip = css.slice(css.indexOf('.iconPressTip {'), css.indexOf('.iconPressTip::before'))
    expect(tip).toContain('display: none;')
    expect(tip).toContain('background: var(--text-strong);')
    expect(tip).toContain('color: var(--surface);')
  })

  it('hangs its label from the edge it is told to', () => {
    render(<IconPress icon={<EditPencilIcon />} label="History" tipSide="end" />)
    expect(screen.getByRole('button', { name: 'History' }).getAttribute('data-tip-side')).toBe('end')
  })

  it('takes a bar’s size when asked, and a row’s size carries no mark (v2.9296)', () => {
    render(
      <>
        <IconPress icon={<EditPencilIcon />} label="Edit" />
        <IconPress icon={<EditPencilIcon />} label="Contract library" size="bar" />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Edit' }).hasAttribute('data-size')).toBe(false)
    const bar = screen.getByRole('button', { name: 'Contract library' })
    expect(bar.getAttribute('data-size')).toBe('bar')
    // The size is the stylesheet's, never a width and a height written on the press.
    expect(bar.style.width).toBe('')
    expect(bar.style.height).toBe('')
    const css = readFileSync('src/index.css', 'utf8')
    const rule = css.slice(css.indexOf(".iconPress[data-size='bar'] {"))
    const body = rule.slice(0, rule.indexOf('}'))
    expect(body).toContain('width: 38px;')
    expect(body).toContain('min-height: 36px;')
    // No height of its own: a bar stretches its presses to one height (finding 727).
    expect(body).toContain('height: auto;')
  })
})
