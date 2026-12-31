// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QuestionPlan } from './QuestionPlan'
const { invoke, rpc, load } = vi.hoisted(() => ({
  invoke: vi.fn(),
  rpc: vi.fn(),
  load: vi.fn(),
}))
vi.mock('../../lib/supabase', () => ({
  supabase: { functions: { invoke }, rpc },
}))
vi.mock('../../lib/pdfjsDocument', () => ({ getPdfLoadingTask: load }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const question = 'On PDF page 1, include Room 103?'
it('keeps hidden history idle and rejects a changed PDF before rendering', async () => {
  const blob = new Blob(['abc'])
  Object.defineProperty(blob, 'arrayBuffer', {
    value: async () => new TextEncoder().encode('abc').buffer,
  })
  invoke.mockResolvedValue({ data: blob, error: null })
  rpc.mockResolvedValue({ data: null, error: null })
  const { rerender } = render(
    <QuestionPlan bid="one" question={question} kind="answer" />,
  )
  expect(invoke).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Show plan' }))
  await screen.findByText(/match this question/)
  expect(rpc).toHaveBeenCalledWith('astra_bid', {
    p_action: 'question_plan',
    p_bid: 'one',
    p_answer: JSON.stringify({
      digest:
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      kind: 'answer',
      question,
    }),
  })
  expect(load).not.toHaveBeenCalled()
  rerender(<QuestionPlan bid="two" question={question} kind="answer" />)
  expect(screen.queryByText(/match this question/)).toBeNull()
  expect(invoke).toHaveBeenCalledTimes(1)
})
it('stops loading when the question disappears and fails closed on a plan error', async () => {
  invoke.mockResolvedValue({ data: null, error: { message: 'denied' } })
  const { unmount } = render(
    <QuestionPlan bid="one" question={question} kind="open" auto />,
  )
  await screen.findByText(/Check plan access/)
  expect(rpc).not.toHaveBeenCalled()
  unmount()
  expect(invoke.mock.calls[0]![1].signal.aborted).toBe(true)
})
