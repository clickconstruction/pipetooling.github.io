// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AstraSheetPreview } from './AstraSheetPreview'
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

it('keeps the underlying question drawer open when Escape closes the sheet', () => {
  const parent = vi.fn()
  const close = vi.fn()
  const proto = HTMLDialogElement.prototype
  const show = proto.showModal
  const hide = proto.close
  proto.showModal = function () {
    this.open = true
  }
  proto.close = function () {
    this.open = false
  }
  try {
    invoke.mockReturnValueOnce(new Promise(() => {}))
    const { unmount } = render(
      <dialog open onCancel={parent}>
        <AstraSheetPreview
          bid="one"
          question={question}
          digest="a"
          target={null}
          line={{ page: 1, name: 'Room 103', source: question }}
          close={close}
        />
      </dialog>,
    )
    fireEvent(
      screen.getByRole('dialog', { name: /Plan preview/ }),
      new Event('cancel', { cancelable: true }),
    )
    expect(close).toHaveBeenCalledTimes(1)
    expect(parent).not.toHaveBeenCalled()
    unmount()
  } finally {
    proto.showModal = show
    proto.close = hide
  }
})

it('checks the original question before opening Count Tooling and rejects changed plans', async () => {
  const proto = HTMLDialogElement.prototype
  const show = proto.showModal
  const hide = proto.close
  proto.showModal = function () {
    this.open = true
  }
  proto.close = function () {
    this.open = false
  }
  try {
    const blob = new Blob(['abc'])
    Object.defineProperty(blob, 'arrayBuffer', {
      value: async () => new TextEncoder().encode('abc').buffer,
    })
    invoke.mockReset().mockResolvedValue({ data: blob, error: null })
    rpc.mockResolvedValue({ data: null, error: null })
    const text = 'Check P1 or P2?'
    const { unmount } = render(
      <QuestionPlan
        bid="one"
        question={text}
        kind="open"
        lead={(words) => <p>{words}</p>}
      />,
    )
    expect(invoke).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'P2' }))
    await screen.findByText(/question or plan has changed/)
    expect(JSON.parse(rpc.mock.calls[0]![1].p_answer)).toMatchObject({
      question: text,
      kind: 'open',
    })
    expect(document.querySelector('iframe')).toBeNull()
    expect(load).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close Count Tooling' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
  } finally {
    proto.showModal = show
    proto.close = hide
  }
})

it('draws only verified Robot Review regions and keeps the note separate', async () => {
  const blob = new Blob(['abc'])
  Object.defineProperty(blob, 'arrayBuffer', {
    value: async () => new TextEncoder().encode('abc').buffer,
  })
  invoke.mockReset().mockResolvedValue({ data: blob, error: null })
  const pin = {
    sheet: 'PP3',
    page: 1,
    role: 'drawing',
    phrase: 'branch',
    x: 200,
    y: 220,
    w: 80,
    h: 30,
  }
  rpc.mockResolvedValue({
    data: { focus: [pin, { ...pin, phrase: 'note 4', role: 'note' }] },
    error: null,
  })
  const viewport = {
    width: 1000,
    height: 600,
    rotation: 0,
    convertToViewportPoint: () => [900, 546],
  }
  const sheet = {
    getViewport: () => viewport,
    getTextContent: async () => ({
      items: [
        { str: 'PP3', width: 30, height: 15, transform: [1, 0, 0, 1, 0, 0] },
      ],
    }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
  }
  load.mockResolvedValue({
    promise: Promise.resolve({ numPages: 1, getPage: async () => sheet }),
    destroy: vi.fn(),
  })
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    stroke: vi.fn(),
    rect: vi.fn(),
    ellipse: vi.fn(),
  }
  const canvas = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  try {
    const { rerender } = render(
      <QuestionPlan
        bid="one"
        question="PP3 note 4. Include the branch?"
        kind="open"
        lead={(text) => <p>{text}</p>}
        auto
      />,
    )
    await screen.findByRole('img', { name: 'branch' })
    expect(ctx.ellipse).toHaveBeenCalledTimes(1)
    expect(ctx.rect).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Wrong spot?'))
    await screen.findByRole('img', { name: 'Full sheet' })
    rerender(
      <QuestionPlan
        bid="two"
        question="PP3 note 4. Include the branch?"
        kind="open"
      />,
    )
    expect(screen.queryByText(/Marks hidden/)).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
  } finally {
    canvas.mockRestore()
  }
})
