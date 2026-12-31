// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { Clarification } from './Clarification'
const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
afterEach(() => {
  cleanup()
  rpc.mockReset()
})

it('asks privately, never answers, and recovers the reply when reopened', async () => {
  const messages: Record<string, string>[] = []
  rpc.mockImplementation((_name, { p_action, p_answer }) => {
    if (p_action === 'clarify')
      messages.push({ ...JSON.parse(p_answer), state: 'queued' })
    return { data: { event: 'current', messages: [...messages] }, error: null }
  })
  const view = (
    <Clarification
      bid="test"
      digest="verified"
      question="Include drain on P1?"
      sheet="P1"
    />
  )
  const { unmount } = render(view)
  const send = screen.getByRole('button', { name: /Send back to robot/ })
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Is this existing?' },
  })
  await waitFor(() => expect(send.hasAttribute('disabled')).toBe(false))
  fireEvent.click(send)
  await screen.findByText('Waiting for Astra')
  expect(messages).toMatchObject([
    {
      sheet: 'P1',
      kind: 'open',
      prompt: 'Is this existing?',
      digest: 'verified',
    },
  ])
  expect(
    rpc.mock.calls.every(([, args]) =>
      ['clarify', 'clarifications'].includes(args.p_action),
    ),
  ).toBe(true)
  expect(
    rpc.mock.calls.find(([, args]) => args.p_action === 'clarify')?.[1].p_event,
  ).toBe('current')
  unmount()
  Object.assign(messages[0]!, {
    state: 'corrected',
    reply: 'P1 marks this as existing.',
  })
  render(view)
  await screen.findByText('Astra corrected its reading')
  expect(screen.getByText('P1 marks this as existing.')).toBeTruthy()
})
