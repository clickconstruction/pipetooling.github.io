// @vitest-environment jsdom
/**
 * The course page (punch list #111, v2.5566): `/training/<slug>` over a fixture course and fake reads. It opens on
 * the first lesson not yet passed with the rail's ticks and the final check locked; four right picks record the
 * lesson once and open Next lesson, a wrong pick offers Try again and counts a try; a course that is off is said
 * so to a helper and previewed by a dev; with every lesson done the final check draws, grades and records a pass.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../contexts/ToastContext'
import { installDomShims, settle } from '../test/renderSmokeMocks'
import { OFFLINE_READ_MESSAGE } from '../lib/offlineRecoveryState'
import Training from './Training'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const auth = vi.hoisted(() => ({ viewer: 'learner-a', role: 'helpers' as string | null, loading: false }))
vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue, useAuthModuleMock } = await import('../test/renderSmokeMocks')
  const byState = new Map<string, ReturnType<typeof makeUseAuthValue>>()
  const value = () => {
    const key = `${auth.viewer}|${auth.role}|${auth.loading}`
    if (!byState.has(key)) byState.set(key, makeUseAuthValue({ user: { id: auth.viewer }, role: auth.role, loading: auth.loading }))
    return byState.get(key)!
  }
  return { ...useAuthModuleMock(), useAuth: value, useOptionalAuth: value }
})

vi.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))

// A fixture course: three lessons in two parts and a bank of twenty, built by the real parser.
vi.mock('../lib/training/courseRegistry', async () => {
  const { buildCourseRegistry } = await import('../lib/training/courseContent')
  const lesson = (title: string, part: number) => `---
title: ${title}
part: ${part}
minutes: 5
from: Unit 1
---
## Why it matters
One short line.

## Must know
- First fact.
- {{figure:controls-ladder|Start at the top.}}
- Second fact with a **number** in it.
- Third fact.
- Fourth fact.

## Traps
- A trap.

## Numbers
- **5 ft** a system
- **20 ft** an engineer
- **2 ft** spoil back

## Check yourself
${[1, 2, 3, 4]
  .map(
    (n) => `${n}. Question ${n}?
- [x] Right
- [ ] Wrong one
- [ ] Wrong two
- [ ] Wrong three
> right: Yes.
> wrong: No, the rule is the other way.`,
  )
  .join('\n\n')}
`
  const bank = `---
title: Final check bank
---
## Questions
${Array.from({ length: 20 }, (_, i) => `${i + 1}. Bank question ${i + 1}?\n- [x] Right\n- [ ] A\n- [ ] B\n- [ ] C\n> right: Yes.\n> wrong: No.`).join('\n\n')}
`
  const course = `---
title: Fixture course
summary: A course for the smoke.
line: A refresher, not a card.
final_draw: 8
final_pass: 6
---
## Parts
0. Start here
1. Foundations
`
  const courses = buildCourseRegistry({
    '../content/training/fixture-course/course.md': course,
    '../content/training/fixture-course/01-first.md': lesson('First lesson', 0),
    '../content/training/fixture-course/02-second.md': lesson('Second lesson', 1),
    '../content/training/fixture-course/03-third.md': lesson('Third lesson', 1),
    '../content/training/fixture-course/final-bank.md': bank,
  })
  return { TRAINING_COURSES: courses, findCourse: (slug: string) => courses.find((c) => c.slug === slug) ?? null }
})

const io = vi.hoisted(() => ({
  enabled: true,
  passed: ['01-first'] as string[],
  passes: [] as Array<{ slug: string; passedOn: string; contentVersion: string }>,
  passLesson: vi.fn(() => Promise.resolve()),
  finishCourse: vi.fn(() => Promise.resolve('pass-1')),
  /** The catalog read rejects with this while set (v2.5962). */
  catalogFailure: null as unknown,
  catalogReads: 0,
}))
vi.mock('../lib/training/trainingIo', () => ({
  loadTrainingCatalog: () => {
    io.catalogReads++
    if (io.catalogFailure) return Promise.reject(io.catalogFailure)
    return Promise.resolve({
      policies: [{ slug: 'fixture-course', title: 'Fixture course', on: io.enabled, requiredRoles: ['helpers'], goodForMonths: 12, dueSoonDays: 30, retakeFrom: null }],
      missing: false,
    })
  },
  loadMyTraining: (viewer: string) => Promise.resolve({
    lessonPasses: { 'fixture-course': viewer === 'learner-a' ? [...io.passed] : ['01-first'] },
    passes: io.passes,
    missing: false,
  }),
  passLesson: io.passLesson,
  finishCourse: io.finishCourse,
}))

function HistoryButtons() {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <button onClick={() => navigate(1)}>Browser forward</button>
    </>
  )
}

function coursePage(path: string, historyButtons = false) {
  return (
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        {historyButtons && <HistoryButtons />}
        <Routes>
          <Route path="/training/:slug" element={<Training />} />
          <Route path="/dashboard" element={<div>Dashboard landing</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  )
}

function open(path = '/training/fixture-course') {
  return render(coursePage(path))
}

function deferredSave() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

function answerLesson() {
  screen.getAllByLabelText('Right').forEach((input) => fireEvent.click(input))
}

function pickRight(fieldset: HTMLElement) {
  fireEvent.click(within(fieldset).getByLabelText('Right'))
}

beforeEach(() => {
  installDomShims()
  window.scrollTo = () => {}
  auth.viewer = 'learner-a'
  auth.role = 'helpers'
  io.enabled = true
  io.passed = ['01-first']
  io.passes = []
  io.passLesson.mockReset()
  io.finishCourse.mockClear()
  io.catalogFailure = null
  io.catalogReads = 0
})
afterEach(cleanup)

describe('Training page', () => {
  it('opens on the first lesson not yet passed, ticks the passed one, and keeps the final check locked', async () => {
    open()
    await screen.findByRole('heading', { level: 2, name: 'Second lesson' })
    await settle()
    expect(screen.getByText(/Part 1 · Lesson 2 of 3/)).toBeTruthy()
    const first = document.querySelector('[data-lesson-row="01-first"]')!
    expect(first.getAttribute('data-done')).toBe('true')
    expect(first.textContent).toContain('✓')
    const finalRow = document.querySelector('[data-final-row]') as HTMLButtonElement
    expect(finalRow.disabled).toBe(true)
    expect(finalRow.textContent).toContain('opens when every lesson is done')
    expect(screen.getByText('1 of 3 lessons completed')).toBeTruthy()
    expect(document.querySelector('[data-standing]')).toBeNull()
    expect((screen.getByText('Next lesson ›') as HTMLButtonElement).disabled).toBe(true)
    // punch list #116: the figure line draws its figure under the sentence, named by its caption, with no bullet
    const figure = document.querySelector('figure[data-training-figure="controls-ladder"]')!
    expect(figure.querySelector('figcaption')?.textContent).toBe('Start at the top.')
    expect(screen.getByRole('img', { name: 'Start at the top.' })).toBeTruthy()
    expect((figure.parentElement as HTMLElement).style.listStyle).toBe('none')
    expect(screen.queryByText('{{figure:controls-ladder|Start at the top.}}')).toBeNull()
  })

  it('four right picks record the lesson once and open Next lesson; a wrong pick offers Try again', async () => {
    open()
    await screen.findByRole('heading', { level: 2, name: 'Second lesson' })
    // The open lesson pins itself in an effect after the record lands; settle so the click lands on the settled check.
    await settle()
    const questions = () => Array.from(document.querySelectorAll('[data-question]')) as HTMLElement[]
    // A wrong pick on the first question, then Try again.
    fireEvent.click(within(questions()[0]!).getByLabelText('Wrong one'))
    await waitFor(() => expect(questions()[0]!.getAttribute('data-state')).toBe('wrong'))
    expect(within(questions()[0]!).getByText(/Not this one/)).toBeTruthy()
    fireEvent.click(within(questions()[0]!).getByText('Try again'))
    await waitFor(() => expect(questions()[0]!.getAttribute('data-state')).toBe('open'))
    for (const q of questions()) pickRight(q)
    await waitFor(() => expect(io.passLesson).toHaveBeenCalledTimes(1))
    expect(io.passLesson).toHaveBeenCalledWith('fixture-course', '02-second', 2)
    expect(screen.getByText(/All four right/)).toBeTruthy()
    expect((screen.getByText('Next lesson ›') as HTMLButtonElement).disabled).toBe(false)
    expect(document.querySelector('[data-lesson-row="02-second"]')!.getAttribute('data-done')).toBe('true')
    fireEvent.click(screen.getByText('Next lesson ›'))
    await screen.findByRole('heading', { level: 2, name: 'Third lesson' })
  })

  it('uses 1–4 to focus a displayed choice without answering, including after a reshuffle', async () => {
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    const question = within(document.querySelectorAll<HTMLElement>('[data-question]')[1]!)
    const checkShortcuts = () => {
      const choices = question.getAllByRole('radio')
      for (const position of [2, 3, 4, 1]) {
        fireEvent.keyDown(document.activeElement!, { key: String(position) })
        expect(document.activeElement).toBe(choices[position - 1])
        expect(question.queryByRole('radio', { checked: true })).toBeNull()
      }
      expect(question.getAllByRole('radio', { description: /1–4.*Space.*Arrow keys/i })).toHaveLength(4)
      expect(screen.getByText('0 of 4 right')).toBeTruthy()
      expect(io.passLesson).not.toHaveBeenCalled()
    }
    act(() => question.getAllByRole('radio')[0]!.focus())
    checkShortcuts()
    fireEvent.click(question.getByLabelText('Wrong one'))
    const retry = question.getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry, { detail: 0 })
    checkShortcuts()
    answerLesson()
    await screen.findByText('2 of 3 lessons completed')
    expect(io.passLesson.mock.calls).toEqual([['fixture-course', '02-second', 2]])
    expect(io.finishCourse).not.toHaveBeenCalled()
  })

  it('keeps keyboard focus visible when an answer is taller than the viewport', async () => {
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    const choices = within(document.querySelector<HTMLElement>('[data-question]')!).getAllByRole('radio')
    act(() => choices[0]!.focus())
    const height = window.innerHeight
    const jump = (position: number, top: number, labelHeight = 3 * height) => {
      const radio = choices[position - 1]!
      const label = radio.closest('label')!
      radio.getBoundingClientRect = () => new DOMRect(0, top, 18, 18)
      label.getBoundingClientRect = () => new DOMRect(0, top + 9 - labelHeight / 2, 200, labelHeight)
      radio.scrollIntoView = vi.fn()
      label.scrollIntoView = vi.fn()
      fireEvent.keyDown(document.activeElement!, { key: String(position) })
      expect(document.activeElement).toBe(radio)
      expect(document.querySelector('input:checked')).toBeNull()
      return { radio: radio.scrollIntoView, label: label.scrollIntoView }
    }
    const center = { block: 'center', inline: 'nearest' }
    expect(jump(4, height + 100).radio).toHaveBeenCalledWith(center)
    expect(jump(1, -100).radio).toHaveBeenCalledWith(center)
    expect(jump(2, height - 18).radio).toHaveBeenCalledWith(center)
    expect(jump(1, 0).radio).toHaveBeenCalledWith(center)
    const visible = jump(3, height / 2)
    expect(visible.radio).not.toHaveBeenCalled()
    expect(visible.label).not.toHaveBeenCalled()
    expect(jump(4, height, 104).label).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    expect(io.passLesson).not.toHaveBeenCalled()
  })

  it('ignores modified, repeated, composing and already handled number keys', async () => {
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    const first = screen.getAllByRole('radio')[0]!
    act(() => first.focus())
    for (const flag of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey', 'repeat', 'isComposing']) {
      expect(fireEvent.keyDown(first, { key: '3', [flag]: true })).toBe(true)
      expect(document.activeElement).toBe(first)
    }
    first.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    fireEvent.keyDown(first, { key: '3' })
    expect(document.activeElement).toBe(first)
    expect(document.querySelector('input:checked')).toBeNull()
    expect(io.passLesson).not.toHaveBeenCalled()
  })

  it('returns keyboard focus to the same question after each Try again without choosing an answer', async ({ onTestFinished }) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(5199)
    onTestFinished(() => clock.mockRestore())
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    const questions = document.querySelectorAll<HTMLElement>('[data-question]')
    pickRight(questions[0]!)
    const second = within(questions[1]!)
    for (const choice of ['Wrong one', 'Wrong two']) {
      const order = second.getAllByRole('radio').map((input) => input.parentElement?.textContent)
      fireEvent.click(second.getByLabelText(choice))
      const retry = second.getByRole('button', { name: 'Try again' })
      retry.focus()
      fireEvent.click(retry, { detail: 0 })
      const reopened = second.getAllByRole('radio')
      expect(reopened.map((input) => input.parentElement?.textContent)).not.toEqual(order)
      expect(document.activeElement).toBe(reopened[0])
      for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
        expect(fireEvent.keyDown(reopened[0]!, { key: 'End', [modifier]: true })).toBe(true)
        expect(document.activeElement).toBe(reopened[0])
      }
      fireEvent.keyDown(reopened[0]!, { key: 'End' })
      expect(document.activeElement).toBe(reopened[3])
      fireEvent.keyDown(reopened[3]!, { key: 'Home' })
      expect(document.activeElement).toBe(reopened[0])
      expect(questions[1]!.querySelector('input:checked, input:disabled')).toBeNull()
      expect(screen.getByText('1 of 4 right')).toBeTruthy()
      expect(io.passLesson).not.toHaveBeenCalled()
    }
    for (const i of [1, 2, 3]) pickRight(questions[i]!)
    await screen.findByText('2 of 3 lessons completed')
    expect(io.passLesson.mock.calls).toEqual([['fixture-course', '02-second', 3]])
    expect(io.finishCourse).not.toHaveBeenCalled()
  })

  it('leaves focus on another question when Try again is activated without focus', async () => {
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    fireEvent.click(screen.getAllByLabelText('Wrong one')[0]!)
    const other = screen.getAllByLabelText('Right')[1]!
    act(() => other.focus())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }), { detail: 0 })
    expect(document.activeElement).toBe(other)
    expect(document.querySelector('input:checked')).toBeNull()
    expect(io.passLesson).not.toHaveBeenCalled()
  })

  it('respects a later focus choice and leaves ordinary answers and pointer retries alone', async () => {
    open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    const other = screen.getAllByLabelText('Right')[1]!
    act(() => other.focus())
    expect(fireEvent.keyDown(other, { key: 'End' })).toBe(true)
    expect(document.activeElement).toBe(other)
    fireEvent.click(screen.getAllByLabelText('Wrong one')[0]!)
    const retry = screen.getByRole('button', { name: 'Try again' })
    retry.focus()
    act(() => {
      retry.click()
      other.focus()
    })
    expect(document.activeElement).toBe(other)
    fireEvent.click(screen.getAllByLabelText('Wrong one')[0]!)
    const pointerRetry = screen.getByRole('button', { name: 'Try again' })
    pointerRetry.focus()
    fireEvent.click(pointerRetry, { detail: 1 })
    expect(document.activeElement).toBe(document.body)
    expect(document.querySelector('input:checked')).toBeNull()
    expect(io.passLesson).not.toHaveBeenCalled()
  })

  it('keeps an unsaved lesson locked and retries the same answers and tries once, even after reading elsewhere', async () => {
    let finish!: () => void
    io.passLesson.mockRejectedValueOnce(new Error('Connection lost')).mockImplementationOnce(
      () => new Promise<void>((resolve) => {
        finish = () => {
          io.passed.push('02-second')
          resolve()
        }
      }),
    )
    const page = open()
    await screen.findByRole('heading', { name: 'Second lesson' })
    fireEvent.click(screen.getAllByLabelText('Wrong one')[0]!)
    fireEvent.click(screen.getByText('Try again'))
    screen.getAllByLabelText('Right').forEach((input) => fireEvent.click(input))
    await settle()
    const expectUnsaved = () => {
      expect(document.querySelector('[data-lesson-row="02-second"]')?.getAttribute('data-done')).toBe('false')
      expect(screen.getByText('1 of 3 lessons completed')).toBeTruthy()
      expect((screen.getByText('Next lesson ›') as HTMLButtonElement).disabled).toBe(true)
      expect(document.querySelector('[data-check-progress]')?.textContent).not.toMatch(/done/i)
      expect(document.querySelectorAll('[data-state="right"]')).toHaveLength(4)
    }
    expectUnsaved()
    expect(screen.getByRole('alert').textContent).toContain('Connection lost')
    fireEvent.click(document.querySelector('[data-lesson-row="01-first"]')!)
    screen.getAllByLabelText('Right').forEach((input) => fireEvent.click(input))
    expect(io.passLesson).toHaveBeenCalledTimes(1)
    fireEvent.click(document.querySelector('[data-lesson-row="02-second"]')!)
    expectUnsaved()
    const retry = screen.getByRole('button', { name: 'Retry save' })
    act(() => {
      retry.click()
      retry.click()
    })
    expectUnsaved()
    expect(io.passLesson.mock.calls).toEqual([['fixture-course', '02-second', 2], ['fixture-course', '02-second', 2]])
    finish()
    await screen.findByText('2 of 3 lessons completed')
    expect((screen.getByText('Next lesson ›') as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText('Retry save')).toBeNull()
    expect(screen.getByText('All four right. This lesson is done.')).toBeTruthy()
    page.unmount()
    open()
    await screen.findByRole('heading', { name: 'Third lesson' })
    expect(document.querySelector('[data-lesson-row="02-second"]')?.getAttribute('data-done')).toBe('true')
    expect(io.passLesson).toHaveBeenCalledTimes(2)
  })

  it('keeps a retry visible on returning before confirmation, then opens fresh practice through history', async ({ onTestFinished }) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000)
    onTestFinished(() => clock.mockRestore())
    const save = deferredSave()
    io.passLesson.mockRejectedValueOnce(new Error('Connection lost')).mockReturnValueOnce(save.promise)
    render(coursePage('/training/fixture-course?lesson=02-second', true))
    await screen.findByRole('heading', { name: 'Second lesson' })
    answerLesson()
    fireEvent.click(await screen.findByText('Retry save'))
    fireEvent.click(document.querySelector('[data-lesson-row="03-third"]')!)
    clock.mockReturnValue(2000)
    fireEvent.click(document.querySelector('[data-lesson-row="02-second"]')!)
    expect(screen.getByText(/Saving lesson/)).toBeTruthy()
    expect(document.querySelectorAll('input:checked')).toHaveLength(4)
    await act(async () => save.resolve())
    expect(screen.getByText('All four right. This lesson is done.')).toBeTruthy()
    expect(document.querySelectorAll('input:checked')).toHaveLength(4)
    expect(screen.getByText('2 of 3 lessons completed')).toBeTruthy()
    fireEvent.click(screen.getByText('Browser back'))
    await screen.findByRole('heading', { name: 'Third lesson' })
    fireEvent.click(screen.getByText('Browser forward'))
    await screen.findByRole('heading', { name: 'Second lesson' })
    expect(screen.getByText('0 of 4 right')).toBeTruthy()
    expect(document.querySelectorAll('input:checked')).toHaveLength(0)
    answerLesson()
    expect(io.passLesson.mock.calls).toEqual(Array(2).fill(['fixture-course', '02-second', 1]))
  })

  it.each([true, false])('handles an earlier retry after returning to the same learner (success: %s)', async (success) => {
    io.passed.push('02-second')
    const old = deferredSave()
    const fresh = deferredSave()
    io.passLesson.mockRejectedValueOnce(new Error('Connection lost')).mockReturnValueOnce(old.promise)
      .mockRejectedValueOnce(new Error('New failure')).mockReturnValueOnce(fresh.promise)
    const route = () => coursePage('/training/fixture-course?lesson=03-third')
    const page = render(route())
    const visit = async (viewer: string, completed: number) => {
      auth.viewer = viewer
      page.rerender(route())
      await screen.findByText(`${completed} of 3 lessons completed`)
      expect(screen.getByText('0 of 4 right')).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(document.querySelectorAll('[data-final-row]:disabled, [data-next-lesson]:disabled')).toHaveLength(2)
    }
    await screen.findByRole('heading', { name: 'Third lesson' })
    answerLesson()
    fireEvent.click(await screen.findByText('Retry save'))
    await visit('learner-b', 1)
    await visit('learner-a', 2)
    if (success) {
      // The learner's read finished before the save did.
      io.passed.push('03-third')
      await act(async () => old.resolve())
    } else {
      answerLesson()
      const retry = await screen.findByText('Retry save')
      act(() => {
        retry.click()
        retry.click()
      })
      await act(async () => old.reject(new Error('Old failure')))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByText(/Saving lesson/)).toBeTruthy()
      expect(screen.getByText('2 of 3 lessons completed')).toBeTruthy()
      io.passed.push('03-third')
      await act(async () => fresh.resolve())
    }
    expect(screen.getByText('3 of 3 lessons completed')).toBeTruthy()
    expect(document.querySelectorAll('[data-final-row]:enabled, [data-next-lesson]:enabled')).toHaveLength(2)
    await visit('learner-b', 1)
    expect(io.passLesson.mock.calls).toEqual(Array(success ? 2 : 4).fill(['fixture-course', '03-third', 1]))
    expect(io.finishCourse).not.toHaveBeenCalled()
  })

  it.each(['dev', 'master_technician', 'assistant', 'controller', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'])(
    'keeps both final controls locked until the last lesson saves for %s',
    async (role) => {
      auth.role = role
      io.passed.push('02-second')
      io.passLesson.mockRejectedValueOnce(new Error('Connection lost'))
      open()
      await screen.findByRole('heading', { name: 'Third lesson' })
      screen.getAllByLabelText('Right').forEach((input) => fireEvent.click(input))
      await settle()
      const locked = () => document.querySelectorAll('[data-final-row]:disabled, [data-next-lesson]:disabled')
      expect(locked()).toHaveLength(2)
      fireEvent.click(screen.getByText('Retry save'))
      await screen.findByText('3 of 3 lessons completed')
      expect(locked()).toHaveLength(0)
      expect(io.passLesson).toHaveBeenCalledTimes(2)
    },
  )

  it('a course that is off is said so to a helper, and previewed by a dev', async () => {
    io.enabled = false
    open()
    await screen.findByText(/is not on yet/)
    cleanup()
    auth.role = 'dev'
    open()
    await screen.findByRole('heading', { level: 2, name: 'Second lesson' })
    expect(screen.getByText('Preview · switched off')).toBeTruthy()
  })

  it('with every lesson done the final check draws, grades and records a pass', async () => {
    io.passed = ['01-first', '02-second', '03-third']
    open('/training/fixture-course?final=1')
    await screen.findByRole('heading', { level: 2, name: /8 questions from every part/ })
    await settle()
    const questions = Array.from(document.querySelectorAll('[data-final-check] [data-question]')) as HTMLElement[]
    expect(questions).toHaveLength(8)
    const handIn = screen.getByText('Hand it in') as HTMLButtonElement
    expect(handIn.disabled).toBe(true)
    for (const q of questions) pickRight(q)
    expect(handIn.disabled).toBe(false)
    fireEvent.click(handIn)
    await waitFor(() => expect(io.finishCourse).toHaveBeenCalledTimes(1))
    expect((io.finishCourse.mock.calls[0] as unknown[])[0]).toMatchObject({ courseSlug: 'fixture-course', score: 8, total: 8, pass: 6 })
    await screen.findByText(/Passed\. 8 of 8 right\. Recorded, due again/)
    await waitFor(() => expect(document.querySelector('[data-standing]')?.getAttribute('data-standing')).toBe('green'))
    expect(screen.getByText('Final check passed')).toBeTruthy()
    fireEvent.click(screen.getByText('‹ Back to the Dashboard'))
    await screen.findByText('Dashboard landing')
  })

  it('an unknown slug says so and offers the Dashboard', async () => {
    open('/training/no-such-course')
    await screen.findByText(/No course is named no-such-course/)
  })

  it('a lost signal reads the offline sentence with Retry beside the Dashboard door; Retry opens the course', async () => {
    io.catalogFailure = new Error('TypeError: Failed to fetch')
    open()
    await screen.findByText(OFFLINE_READ_MESSAGE)
    expect(screen.getByText('‹ Dashboard')).toBeTruthy()
    io.catalogFailure = null
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('heading', { level: 2, name: 'Second lesson' })
    expect(io.catalogReads).toBe(2)
  })

  it('a refused read names its reason after the page’s own sentence, with no Retry', async () => {
    io.catalogFailure = Object.assign(new Error('permission denied for table training_courses'), { code: '42501' })
    open()
    await screen.findByText("Could not read your training. You don't have access to this record.")
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})
