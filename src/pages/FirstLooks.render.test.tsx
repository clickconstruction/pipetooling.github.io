// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import type { FirstLookDeskIo } from '../lib/firstLook/deskIo'
import { firstLookAskLine } from '../lib/firstLook/look'
import { renderWithProviders } from '../test/renderSmokeMocks'
import FirstLooks from './FirstLooks'

vi.mock('../lib/firstLook/deskIo', () => ({ firstLookDeskIo: {} }))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ profileName: 'Rosa Sample' })
})

const contactId = '11111111-2222-4333-8444-555555555555'
const code = 'k7m2p9xq4d'
const url = `${window.location.origin}/show/${code}`
const message = firstLookAskLine({ customerFirst: null, me: 'Rosa Sample', url })
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
})

const setClipboard = (writeText?: (text: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText && { writeText } })
}

function draw(linked = true) {
  const list = vi.fn<FirstLookDeskIo['list']>().mockResolvedValue({ ok: true, value: [] })
  const mint = vi.fn<FirstLookDeskIo['mint']>().mockResolvedValue({ ok: true, value: { code, lookId: 'look-1' } })
  const io = { list, mint, close: vi.fn(), looked: vi.fn(), remove: vi.fn() }
  renderWithProviders(<FirstLooks io={io} />, { route: linked ? `/first-looks?contact=${contactId}` : '/first-looks' })
  return { list, mint }
}

const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}

async function makeLink() {
  const form = screen.getByLabelText('What to call this look').parentElement!
  await act(async () => {
    fireEvent.click(within(form).getByRole('button', { name: 'Make a link' }))
  })
  return within(screen.getByTestId('first-look-fresh'))
}

it.each([true, false])('explains the two choices before minting and keeps the contact unchanged (linked %s)', async (linked) => {
  const { mint } = draw(linked)
  const intro = screen.getByRole('heading', { name: 'First looks' }).nextElementSibling?.textContent
  expect(intro).toContain('“Copy message with link” for the full request')
  expect(intro).toContain('“Copy the link” for the URL alone')
  expect(intro).toContain('This page sends nothing.')
  expect(intro).not.toContain('Copy the ask')
  if (linked) expect(intro).toContain("person's text thread")
  else {
    expect(intro).toContain('for testing')
    expect(intro).not.toContain('thread')
  }
  const fresh = await makeLink()
  expect(mint).toHaveBeenCalledWith({ contactId: linked ? contactId : null, label: '' })
  expect(fresh.getAllByRole('button').map((b) => b.textContent)).toEqual(['Copy the link', 'Copy message with link'])
})

it.each([
  ['Copy the link', 'Link to copy manually', url],
  ['Copy message with link', 'Message with link to copy manually', message],
])('keeps the exact attempted text through a poll and clears it on retry for %s', async (button, label, text) => {
  vi.useFakeTimers()
  const write = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined)
  setClipboard(write)
  const { list } = draw()
  const fresh = await makeLink()
  await press(button)
  expect(write).toHaveBeenCalledWith(text)
  expect(fresh.getByRole('alert').textContent).toContain('not copied')
  const field = fresh.getByRole('textbox', { name: label }) as HTMLTextAreaElement
  expect(field.readOnly).toBe(true)
  expect(field.value).toBe(text)
  field.focus()
  await vi.advanceTimersByTimeAsync(20)
  expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe(text)
  const calls = list.mock.calls.length
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000) })
  expect(list).toHaveBeenCalledTimes(calls + 1)
  expect(fresh.getByRole('textbox')).toBe(field)
  await press(button)
  expect(fresh.queryByRole('alert')).toBeNull()
  expect(fresh.queryByRole('textbox')).toBeNull()
  expect(fresh.getByRole('status').textContent).toContain('Copied')
})

it('keeps desk errors separate when the clipboard is missing and the next copy succeeds', async () => {
  setClipboard()
  const { list } = draw()
  const fresh = await makeLink()
  list.mockResolvedValueOnce({ ok: false, error: { message: 'Desk unavailable', status: 503 } })
  await press('Read again')
  await press('Copy message with link')
  expect((fresh.getByRole('textbox') as HTMLTextAreaElement).value).toBe(message)
  setClipboard(async () => {})
  await press('Copy the link')
  expect(screen.getByText('Desk unavailable')).toBeTruthy()
  expect(fresh.queryByRole('alert')).toBeNull()
  expect(fresh.getByRole('status').textContent).toBe('Copied the link')
})

it('replaces a success on opposite denial and gives a later success its own two seconds', async () => {
  vi.useFakeTimers()
  const write = vi.fn().mockResolvedValue(undefined)
  setClipboard(write)
  draw()
  const fresh = await makeLink()
  await press('Copy the link')
  await act(async () => { await vi.advanceTimersByTimeAsync(50) })
  write.mockRejectedValueOnce(new Error('denied'))
  await press('Copy message with link')
  expect(fresh.queryByText('Copied the link')).toBeNull()
  expect((fresh.getByRole('textbox') as HTMLTextAreaElement).value).toBe(message)
  await press('Copy the link')
  await act(async () => { await vi.advanceTimersByTimeAsync(1950) })
  expect(fresh.getByRole('status').textContent).toBe('Copied the link')
  await act(async () => { await vi.advanceTimersByTimeAsync(50) })
  expect(fresh.queryByText('Copied the link')).toBeNull()
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

it.each([
  ['Copy the link', url, 'Copied the link', 'Copy message with link', message],
  ['Copy message with link', message, 'Copied message with link', 'Copy the link', url],
])('finishes %s before allowing a different write or a replacement link', async (first, text, success, other, nextText) => {
  const { mint } = draw()
  const fresh = await makeLink()
  const delay = deferred<void>()
  let buffer = 'Previous text'
  const write = vi.fn(async (value: string) => {
    await delay.promise
    buffer = value
  })
  setClipboard(write)
  await press(first)
  await press(other)
  await press(first)
  for (const button of screen.getAllByRole('button', { name: 'Make a link' })) fireEvent.click(button)
  await press('Read again')
  expect(write).toHaveBeenCalledTimes(1)
  expect(mint).toHaveBeenCalledTimes(1)
  expect(buffer).toBe('Previous text')
  expect(fresh.getByRole('status').textContent).toBe('Copying…')
  await act(async () => { delay.resolve() })
  expect(buffer).toBe(text)
  expect(fresh.getByRole('status').textContent).toBe(success)
  expect(write).toHaveBeenCalledTimes(1)
  await press(other)
  expect(write).toHaveBeenCalledTimes(2)
  expect(buffer).toBe(nextText)
})

it('keeps a delayed denial available for manual copying until an explicit retry', async () => {
  const delay = deferred<void>()
  const write = vi.fn().mockReturnValueOnce(delay.promise).mockResolvedValue(undefined)
  setClipboard(write)
  draw()
  const fresh = await makeLink()
  await press('Copy message with link')
  await press('Copy the link')
  await act(async () => { delay.reject(new Error('denied')) })
  expect(write).toHaveBeenCalledTimes(1)
  expect(fresh.queryByRole('status')).toBeNull()
  expect((fresh.getByRole('textbox') as HTMLTextAreaElement).value).toBe(message)
  await press('Copy the link')
  expect(write).toHaveBeenLastCalledWith(url)
  expect(fresh.queryByRole('textbox')).toBeNull()
  expect(fresh.getByRole('status').textContent).toBe('Copied the link')
})

it.each([true, false])('blocks old copies while making a replacement link (success %s)', async (ok) => {
  const { mint } = draw()
  const write = vi.fn().mockResolvedValue(undefined)
  setClipboard(write)
  await makeLink()
  await press('Copy the link')
  const next = deferred<Awaited<ReturnType<FirstLookDeskIo['mint']>>>()
  mint.mockReturnValueOnce(next.promise)
  await makeLink()
  await press('Copy the link')
  await press('Copy message with link')
  expect(write).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Copied the link')).toBeNull()
  const nextCode = 'n7m2p9xq4d'
  await act(async () => {
    next.resolve(ok
      ? { ok: true, value: { code: nextCode, lookId: 'look-2' } }
      : { ok: false, error: { message: 'Try later', status: 503 } })
  })
  expect(write).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Copied the link')).toBeNull()
  await press('Copy message with link')
  expect(write).toHaveBeenLastCalledWith(ok ? message.replace(code, nextCode) : message)
  if (!ok) expect(screen.getByText('Try later')).toBeTruthy()
})

it('guards both entry points even before the pending state renders', async () => {
  const { mint } = draw()
  const fresh = await makeLink()
  const write = vi.fn().mockImplementationOnce(async () => {
    fireEvent.click(fresh.getByRole('button', { name: 'Copy the link' }))
    for (const button of screen.getAllByRole('button', { name: 'Make a link' })) fireEvent.click(button)
  })
  setClipboard(write)
  await press('Copy message with link')
  expect(write).toHaveBeenCalledTimes(1)
  expect(mint).toHaveBeenCalledTimes(1)
  expect(fresh.getByRole('status').textContent).toBe('Copied message with link')
})

const previousShown = 'Couldn’t make a new link. The previous link is still shown.'
const refusal = { ok: false, error: { message: 'Link unavailable', status: 503 } } as const

it.each(['form', 'empty list'])('keeps an immediate refusal from the %s beside the form until an explicit retry', async (entry) => {
  vi.useFakeTimers()
  const { list, mint } = draw()
  const write = vi.fn().mockResolvedValue(undefined)
  setClipboard(write)
  const fresh = await makeLink()
  await press('Copy message with link')
  const label = screen.getByLabelText('What to call this look') as HTMLInputElement
  fireEvent.change(label, { target: { value: 'Second look' } })
  mint.mockResolvedValueOnce(refusal)
  const buttons = screen.getAllByRole('button', { name: 'Make a link' })
  expect(buttons).toHaveLength(2)
  await act(async () => { fireEvent.click(buttons[entry === 'form' ? 0 : 1]!) })
  expect(fresh.queryByRole('status')).toBeNull()
  const form = within(label.parentElement!.parentElement!)
  expect(form.getByRole('alert').textContent).toContain(previousShown)
  expect(form.getByText('Link unavailable')).toBeTruthy()
  expect(label.value).toBe('Second look')
  const calls = list.mock.calls.length
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000) })
  await press('Read again')
  expect(list).toHaveBeenCalledTimes(calls + 2)
  expect(form.getByRole('alert').textContent).toContain(previousShown)
  await press('Copy the link')
  expect(write).toHaveBeenLastCalledWith(url)
  expect(form.getByRole('alert').textContent).toContain(previousShown)
  const newCode = 'n7m2p9xq4d'
  mint.mockResolvedValueOnce({ ok: true, value: { code: newCode, lookId: 'look-2' } })
  const next = await makeLink()
  expect(mint).toHaveBeenLastCalledWith({ contactId, label: 'Second look' })
  expect(form.queryByRole('alert')).toBeNull()
  expect(next.queryByRole('status')).toBeNull()
  expect(label.value).toBe('')
  await press('Copy the link')
  expect(write).toHaveBeenLastCalledWith(url.replace(code, newCode))
})

it.each([
  ['Copy the link', url],
  ['Copy message with link', message],
])('preserves the manual field for %s and a separate desk error on failed replacement and dismissal', async (button, text) => {
  const { mint, list } = draw(false)
  setClipboard()
  const fresh = await makeLink()
  await press(button)
  list.mockResolvedValueOnce({ ok: false, error: { message: 'Desk unavailable', status: 503 } })
  await press('Read again')
  mint.mockResolvedValueOnce(refusal)
  await makeLink()
  expect(screen.getByText(previousShown)).toBeTruthy()
  expect(screen.getByText('Desk unavailable')).toBeTruthy()
  expect((fresh.getByRole('textbox') as HTMLTextAreaElement).value).toBe(text)
  expect(fresh.getByText('Previous link')).toBeTruthy()
  await press('Dismiss')
  expect(screen.queryByText(previousShown)).toBeNull()
  expect(fresh.getByText('Current link')).toBeTruthy()
  expect(fresh.getByText(url, { selector: 'div' })).toBeTruthy()
  expect(screen.getByText('Desk unavailable')).toBeTruthy()
  expect((fresh.getByRole('textbox') as HTMLTextAreaElement).value).toBe(text)
  expect(mint).toHaveBeenCalledTimes(2)
  const retry = deferred<Awaited<ReturnType<FirstLookDeskIo['mint']>>>()
  mint.mockReturnValueOnce(retry.promise)
  await makeLink()
  expect(fresh.getByText('Current link')).toBeTruthy()
  expect(fresh.getByText(url, { selector: 'div' })).toBeTruthy()
  const newCode = 'n7m2p9xq4d'
  await act(async () => { retry.resolve({ ok: true, value: { code: newCode, lookId: 'look-2' } }) })
  expect(fresh.queryByText(url)).toBeNull()
  expect(fresh.getByText(url.replace(code, newCode))).toBeTruthy()
  expect(fresh.queryByRole('textbox')).toBeNull()
})

it('reports a rejected first request without implying that a previous link exists', async () => {
  const { mint } = draw()
  mint.mockRejectedValueOnce(new Error('Connection lost'))
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Make a link' })[0]!)
  })
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toContain('Couldn’t make a link.')
  expect(alert.textContent).not.toContain('previous')
  expect(screen.queryByTestId('first-look-fresh')).toBeNull()
  await makeLink()
  expect(screen.queryByRole('alert')).toBeNull()
})
