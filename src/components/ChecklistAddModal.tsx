import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { activeUsersQuery } from '../lib/people/fetchActiveUsers'
import { useAuth } from '../hooks/useAuth'
import { useIsMobile } from '../hooks/useIsMobile'
import { canWorkBidFollowup, withBidFollowupLink } from '../lib/bids/bidFollowupTask'
import { useOptionalToastContext } from '../contexts/ToastContext'
import { useChecklistAddModal } from '../contexts/ChecklistAddModalContext'
import { getNextDisplayOrders } from '../utils/checklistOrder'
import { syncChecklistTitleTextareaHeight } from '../lib/syncChecklistTitleTextareaHeight'
import { isAssistantLike } from '../lib/subcontractorLikeRole'
import { checklistJobLinks, composeChecklistJobTitle, type ChecklistJobPreset } from '../lib/checklistJobPreset'
import { parseLines } from '../lib/taskCriteria'
import { writeItemLines } from '../lib/taskLinesIo'
import { asksForPhotoDefault } from '../lib/taskProgress'
import type { TaskPlaceDraft } from '../lib/tasks/taskPlace'
import { sentenceWithMap, taskMapAfterPlace, type TaskMapDraft } from '../lib/tasks/taskMapPick'
import { newTaskAssigneeRows, newTaskSend } from '../lib/tasks/newTaskSend'
import { newTaskHalfSentWords, type NewTaskHalfSentStep } from '../lib/tasks/newTaskHalfSent'
import type { TaskSpotPhotoDraft } from './checklist/TaskSpotPhotoField'
import { putTaskSpotPhoto } from '../lib/tasks/taskSpotPhotoIo'
import {
  NEW_TASK_PEOPLE_FAILED,
  NEW_TASK_PEOPLE_READING,
  newTaskFirstPerson,
  newTaskPeopleArea,
  newTaskSentence,
  newTaskWindowRole,
  taskPersonName,
  taskSendLabel,
  type TaskAddKey,
} from '../lib/tasks/newTaskWindow'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { checkSupabaseError, formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import OfflineRetryPanel from './OfflineRetryPanel'
import { DONE_WHEN_HINT } from '../lib/tasks/taskRowsOnAPhone'
import { useRecentTaskAssignees } from '../hooks/useRecentTaskAssignees'
import { useModalStackEntry } from '../hooks/useModalStackEntry'
import { TaskFormRows } from './checklist/newTask/TaskFormRows'
import { TASK_WORDS_BOX_STYLE, focusPeopleSearchIfOpen } from './checklist/newTask/taskWindowBits'
import { TaskSendBar } from './checklist/newTask/TaskSendBar'
import { TaskWindowClose, TaskWindowShell } from './checklist/newTask/TaskWindowShell'
import { ADD_TASK_PICKER_Z, ADD_TASK_WINDOW_Z } from '../lib/windowLayers'

function toLocalDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

type UserRole =
  | 'dev'
  | 'master_technician'
  | 'assistant'
  | 'subcontractor'
  | 'helpers'
  | 'estimator'
  | 'primary'

export default function ChecklistAddModal({
  overlayBackground = 'rgba(0,0,0,0.5)',
  goToChecklistKeepsModalOpen = true,
}: { overlayBackground?: string; goToChecklistKeepsModalOpen?: boolean } = {}) {
  const { user: authUser, role: authRole } = useAuth()
  const navigate = useNavigate()
  const phone = useIsMobile()
  const modalContext = useChecklistAddModal()
  const toast = useOptionalToastContext()
  const followup = modalContext?.initialPreset?.bidFollowup
  const [roster, setUsers] = useState<Array<{ id: string; name: string; email: string; role: string }>>([])
  const users = useMemo(() => followup ? roster.filter(u => canWorkBidFollowup(u.role)) : roster, [roster, followup])
  const invalidRecipient = (ids: string[]) => followup && ids.some(id => !users.some(u => u.id === id))
  /**
   * The read of the people (finding 479). `answered` is that a read has come back with its rows, on this open or an
   * earlier one. `failure` is the last read's failure, kept until a read answers. `reading` is a read on its way.
   * What the window draws of the three is `newTaskPeopleArea`'s call.
   */
  const [peopleRead, setPeopleRead] = useState<{ answered: boolean; reading: boolean; failure: OfflineRecoveryLastError | null }>({
    answered: false,
    reading: false,
    failure: null,
  })
  /** Ticks on a press of Retry, so the people are read again. */
  const [peopleTick, setPeopleTick] = useState(0)
  /** The number of the newest read of the people: an older one that answers late is dropped. */
  const peopleReadSeq = useRef(0)
  /** The faces (v2.7085): the people given to last, newest task first, in place of three names in the order the rows came back. */
  const recentAssigneeIds = useRecentTaskAssignees(authUser?.id ?? null, Boolean(modalContext?.isOpen))
  /**
   * The person's role. The window draws nothing for a role that may not give a task, and it used to know the role
   * from its own read alone, made again on every open (finding 347, a phone walk of 2026-11-27). So the first open
   * waited on that read, and a read that failed blanked the role: an open window vanished while the app still held
   * it as open, and no later press of ＋ New task could draw it until a reload. A lost sign-in lock is such a failure.
   *
   * The role the app already holds for the signed-in person stands in until the read answers, and a read that fails
   * keeps the role it had.
   */
  const [readRole, setReadRole] = useState<UserRole | null>(null)
  const role = newTaskWindowRole(readRole, authRole) as UserRole | null
  /** user ids among the assignees that have ≥1 push device (null = unknown/not fetched). */
  const [pushEnabledIds, setPushEnabledIds] = useState<Set<string> | null>(null)
  /** The rows under the words (v2.7085) keep what is open themselves. A new open of the window gives them a new key, so they start closed. */
  const [rowsKey, setRowsKey] = useState(0)
  /** The press of the Add row the rows open with: the links, for a task that arrives with some. */
  const [rowsOpen, setRowsOpen] = useState<TaskAddKey | null>(null)
  /** People who get a face though they are not recent: whoever the window opened on. */
  const [seatIds, setSeatIds] = useState<string[]>([])
  /** Task cards (#273, PR 2): the Done when… lines, one a row; each becomes a box the person ticks. */
  const [linesText, setLinesText] = useState('')
  const lineCount = parseLines(linesText).length
  /** The writer's switch (PR 4): on by itself once a line is written, off on a plain one-off, until the writer touches it. */
  const [asksForPhotoPick, setAsksForPhotoPick] = useState<boolean | null>(null)
  /** The key of the one thing a preset's card is made for; written to the card after it is made (punch list #334, PR 12). */
  const [sourceTag, setSourceTag] = useState<string | null>(null)
  // Punch list #328: where the work is. Null is a task with no place, the default.
  const [place, setPlace] = useState<TaskPlaceDraft | null>(null)
  // Punch list #345: the task's painted map, with or without a place. Null is a task with no map, the default.
  const [taskMap, setTaskMap] = useState<TaskMapDraft | null>(null)
  // PR 6: the giver's photo of the spot, held here until the task has an id to file it under.
  const [spotPhoto, setSpotPhoto] = useState<TaskSpotPhotoDraft | null>(null)
  const asksForPhoto = asksForPhotoPick ?? asksForPhotoDefault(lineCount)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const titleInputRef = useRef<HTMLTextAreaElement | null>(null)
  const saveButtonRef = useRef<HTMLButtonElement>(null)
  /** Tab cycles title → people search (when the full list is open) → Send → title (Shift+Tab reverses); other controls stay mouse-reachable. */
  const ASSIGN_SEARCH_ID = 'checklist-add-assign-search'
  const [form, setForm] = useState({
    title: '',
    links: [] as string[],
    /** The job bar (v2.3751): set by a "send this job as a task" door; Send composes `{{1:<num · name>}} — <title>` around it. */
    job: null as ChecklistJobPreset | null,
    assigned_to_user_ids: [] as string[],
    repeat_type: 'once' as 'day_of_week' | 'days_after_completion' | 'once',
    repeat_days_of_week: [] as number[],
    repeat_days_after: 1,
    repeat_end_date: '',
    start_date: toLocalDateString(new Date()),
    due_date: '',
    show_until_completed: true,
    notify_on_complete_user_id: '',
    notify_creator_on_complete: true,
    reminder_time: '',
    reminder_daily: true,
    remind_day_before: false,
    escalate_enabled: false,
    escalate_days: 3,
  })
  /** The When control (v2.2058): scheduling is first-class, not "Advanced". */
  const [when, setWhen] = useState<'today' | 'date' | 'repeat'>('today')
  const [repeatMode, setRepeatMode] = useState<'weekly' | 'after_done'>('weekly')

  const canManage = useMemo(
    () =>
      role === 'dev' ||
      role === 'master_technician' ||
      isAssistantLike(role) ||
      role === 'primary' ||
      role === 'estimator' ||
      role === 'subcontractor' ||
      role === 'helpers',
    [role],
  )

  // Reachability (v2.2096): which assignees can this reminder actually reach?
  // push_subscriptions is SELECT-visible to dev/master/assistant-like only.
  const canSeeReach = role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  useEffect(() => {
    if (!modalContext?.isOpen || !canSeeReach || !form.reminder_time || form.assigned_to_user_ids.length === 0) {
      setPushEnabledIds(null)
      return
    }
    let cancelled = false
    const ids = form.assigned_to_user_ids
    withSupabaseRetry(() => supabase.from('push_subscriptions').select('user_id').in('user_id', ids), 'load phone alert list')
      .then((data) => {
        if (cancelled) return
        setPushEnabledIds(new Set(((data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id)))
      })
      .catch(() => {
        // A read that fails is not an answer. Until finding 488 it drew every person as *no phone alerts set up*.
        if (!cancelled) setPushEnabledIds(null)
      })
    return () => {
      cancelled = true
    }
  }, [modalContext?.isOpen, canSeeReach, form.reminder_time, form.assigned_to_user_ids])

  useEffect(() => {
    if (!modalContext?.isOpen) return
    // The people, read again on each open and on a press of Retry. A read that fails keeps the people it had and
    // its reason: until finding 479 the failure was thrown away and an empty list written over the one already read.
    // Only the newest read lands. One that answers after the window shut still does, so the next open has its faces.
    const seq = ++peopleReadSeq.current
    setPeopleRead((p) => ({ ...p, reading: true }))
    withSupabaseRetry(
      // Tier-2 #19 (J30-2): assignee picker = active people (no twins); dev rows stay — tasks go to the owner.
      () => activeUsersQuery<{ id: string; name: string; email: string; role: string }>('id, name, email, role', { includeDev: true, withLogin: true }),
      'load people list',
    )
      .then((rows) => {
        if (seq !== peopleReadSeq.current) return
        setUsers(rows ?? [])
        setPeopleRead({ answered: true, reading: false, failure: null })
      })
      .catch((e: unknown) => {
        if (seq !== peopleReadSeq.current) return
        setPeopleRead((p) => ({ ...p, reading: false, failure: recoveryFailureFromError(e, NEW_TASK_PEOPLE_FAILED) }))
      })
  }, [modalContext?.isOpen, authUser?.id, peopleTick])

  useEffect(() => {
    if (!modalContext?.isOpen) return
    if (authUser?.id) {
      const userId = authUser.id
      withSupabaseRetry(() => supabase.from('users').select('role').eq('id', userId).single(), 'load role')
        .then((data) => {
          const read = (data as { role: UserRole } | null)?.role ?? null
          if (read) setReadRole(read)
        })
        // A read that fails answers no row. It keeps the role it had: blanking it took an open window away (finding 347).
        .catch(() => {})
    }
  }, [modalContext?.isOpen, authUser?.id])

  useEffect(() => {
    if (!followup && modalContext?.isOpen && users.length > 0 && form.assigned_to_user_ids.length === 0) {
      const defaultId = newTaskFirstPerson(
        modalContext.initialAssigneeUserId,
        users,
        authUser?.id ?? null
      )
      if (defaultId) {
        setForm((f) => ({ ...f, assigned_to_user_ids: [defaultId] }))
        setSeatIds((prev) => (prev.includes(defaultId) ? prev : [...prev, defaultId]))
      }
    }
  }, [modalContext?.isOpen, modalContext?.initialAssigneeUserId, followup, users, form.assigned_to_user_ids.length, authUser?.id])

  /**
   * One reset per open (v2.2195): this effect's deps include `users` and
   * `authUser` so the default assignee can be computed, but their async
   * settling used to RE-FIRE the reset and wipe a draft the user was already
   * typing (the CI flake that blocked three unrelated merges on 2026-08-23 —
   * and a real wipe on slow connections). The key guards: reset only when the
   * modal (re)opens or its preset changes; the effect below fills the default
   * assignee when the roster lands later.
   */
  const formResetKeyRef = useRef<string | null>(null)
  useEffect(() => {
    if (!modalContext?.isOpen) {
      formResetKeyRef.current = null
      return
    }
    {
      const resetKey = JSON.stringify([
        modalContext.initialAssigneeUserId ?? null,
        modalContext.initialPreset ?? null,
      ])
      if (formResetKeyRef.current === resetKey) return
      formResetKeyRef.current = resetKey
    }
    {
      const defaultAssignee = modalContext.initialPreset?.bidFollowup ? null : newTaskFirstPerson(
        modalContext.initialAssigneeUserId,
        users,
        authUser?.id ?? null
      )
      const preset = modalContext.initialPreset
      const presetLinks = preset?.links?.filter((u) => u.trim()) ?? []
      setForm({
        title: preset?.title ?? '',
        links: presetLinks.length ? [...presetLinks] : [],
        job: preset?.job ?? null,
        assigned_to_user_ids: defaultAssignee ? [defaultAssignee] : [],
        repeat_type: 'once',
        repeat_days_of_week: [],
        repeat_days_after: 1,
        repeat_end_date: '',
        start_date: toLocalDateString(new Date()),
        due_date: '',
        show_until_completed: true,
        notify_on_complete_user_id: preset?.tellUserId ?? '',
        notify_creator_on_complete: true,
        reminder_time: '',
        reminder_daily: true,
        remind_day_before: false,
        escalate_enabled: false,
        escalate_days: 3,
      })
      setFormError(null)
      setPlace(preset?.place ?? null)
      // A place that brings its way in makes that the task's map, by the window's own rule (`taskMapAfterPlace`). Until
      // v2.7582 a window opened on a place dropped the way, and Send then saved the place with no map.
      setTaskMap(taskMapAfterPlace(null, preset?.place ?? null))
      setSpotPhoto(null)
      // The job bar already shows its link, so the links stay closed behind it (v2.3751).
      setRowsOpen(presetLinks.length > 0 && !preset?.job ? 'link' : null)
      setSeatIds(defaultAssignee ? [defaultAssignee] : [])
      setRowsKey((k) => k + 1)
      setWhen(preset?.when ?? 'today')
      setRepeatMode('weekly')
      // A card written for one specific thing arrives with what finished looks like, shown open so the sender reads it.
      const presetLines = (preset?.doneWhen ?? []).map((l) => l.trim()).filter(Boolean)
      setLinesText(presetLines.join('\n'))
      // One panel opens under the Add row at a time (punch list #331): the lines take it from the links.
      if (presetLines.length > 0) setRowsOpen('lines')
      setAsksForPhotoPick(preset?.asksForPhoto ?? null)
      setSourceTag(preset?.sourceTag?.trim() || null)
    }
  }, [
    modalContext?.isOpen,
    modalContext?.initialAssigneeUserId,
    modalContext?.initialPreset,
    users,
    authUser?.id,
  ])

  useLayoutEffect(() => {
    if (!modalContext?.isOpen) return
    syncChecklistTitleTextareaHeight(titleInputRef.current)
  }, [modalContext?.isOpen, form.title])

  useLayoutEffect(() => {
    if (!modalContext?.isOpen || !canManage) return
    // Focus immediately, then retry across the next two frames so it still lands when the
    // field mounts/paints late — e.g. the slower async standalone-PWA open (auth → role → users).
    const focusTitle = () => titleInputRef.current?.focus({ preventScroll: true })
    focusTitle()
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      focusTitle()
      raf2 = requestAnimationFrame(focusTitle)
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [modalContext?.isOpen, canManage])

  /**
   * The day rows a new task gets at once (`newTaskInstanceDates`), each with its people. A write that fails throws its
   * reason: until finding 488 both answers were thrown away, and a task could land on no day and read as sent.
   */
  async function generateInstances(itemId: string, instanceDates: string[], assigneeIds: string[]) {
    if (assigneeIds.length === 0) return

    for (const scheduledDate of instanceDates) {
      // Upsert against the (item, date) unique index — idempotent by construction.
      const made = await supabase
        .from('checklist_instances')
        .upsert(
          { checklist_item_id: itemId, scheduled_date: scheduledDate },
          { onConflict: 'checklist_item_id,scheduled_date', ignoreDuplicates: false },
        )
        .select('id')
        .single()
      checkSupabaseError(made, 'save task days')
      const instanceId = (made.data as { id: string } | null)?.id
      if (!instanceId) throw new Error('A day row was not made.')
      const on = await supabase.from('checklist_instance_assignees').insert(
        assigneeIds.map((uid) => ({ checklist_instance_id: instanceId, user_id: uid }))
      )
      checkSupabaseError(on, 'save task days')
    }
  }

  async function saveItem() {
    if (!authUser?.id || !modalContext) return
    if (submitting) return
    setFormError(null)
    if (invalidRecipient(form.assigned_to_user_ids)) {
      setFormError('Choose a teammate who can open bid follow-up.')
      return
    }
    const trimmedTitle = form.title.trim()
    // The job bar stores the pre-v2.3751 shape — the token, the dash, the typed
    // text, the job as link [1] — so nothing downstream sees a change.
    const baseTitle = form.job ? composeChecklistJobTitle(form.job, trimmedTitle) : trimmedTitle
    const extraLinks = form.job ? checklistJobLinks(form.job, form.links) : form.links.filter(Boolean)
    const stored = followup ? withBidFollowupLink(followup, trimmedTitle, extraLinks) : { title: baseTitle, links: extraLinks }
    // The refusals, the row and the days are the send's own rules (v2.7584, `newTaskSend`): the dev seat's plan_task
    // runs the same ones, so a task given there lands as one given here.
    const send = newTaskSend(
      {
        typed: trimmedTitle,
        title: stored.title,
        links: stored.links,
        assigneeIds: form.assigned_to_user_ids,
        when,
        repeatMode,
        startDate: form.start_date,
        repeatDaysOfWeek: form.repeat_days_of_week,
        repeatDaysAfter: form.repeat_days_after,
        repeatEndDate: form.repeat_end_date,
        dueDate: form.due_date,
        showUntilCompleted: form.show_until_completed,
        notifyOnCompleteUserId: form.notify_on_complete_user_id,
        notifyCreatorOnComplete: form.notify_creator_on_complete,
        reminderTime: form.reminder_time,
        reminderDaily: form.reminder_daily,
        remindDayBefore: form.remind_day_before,
        escalateEnabled: form.escalate_enabled,
        escalateDays: form.escalate_days,
        asksForPhoto,
        place,
        map: taskMap,
      },
      { userId: authUser.id },
      { today: toLocalDateString(new Date()), now: new Date().toISOString() },
    )
    if (!send.ok) {
      setFormError(send.error)
      return
    }
    setSubmitting(true)
    try {
      // Some columns are younger than the generated types, hence the cast.
      const { data, error } = await supabase
        .from('checklist_items')
        .insert(send.row as never)
        .select('id')
        .single()
      if (error) {
        // Nothing landed, so the window stays as it is and Send can be pressed again. The reason is the server's own,
        // by its class: a result's error is a plain object, and its bare `message` read the same for every refusal.
        setFormError(formatErrorMessage(error, 'The task was not sent.'))
        return
      }
      const newId = (data as { id: string })?.id
      if (newId) {
        // Where the card came from, on the card itself. Written apart from the insert, so a card is still made if this
        // does not land: the page that made it then finds it by its link. The column is younger than the generated types.
        // Its answer is left unread on purpose: the card's first link carries the same tag (`callTodoState`).
        if (sourceTag) await supabase.from('checklist_items').update({ source_tag: sourceTag } as never).eq('id', newId)
        // The task is made. Its people and its day rows follow, and each write's failure is read (finding 488): until
        // then the window closed over a task with nobody on it, and a read that threw here left Send doing nothing.
        let step: NewTaskHalfSentStep = 'people'
        try {
          const nextOrders = await getNextDisplayOrders(form.assigned_to_user_ids)
          const put = await supabase.from('checklist_item_assignees').insert(newTaskAssigneeRows(newId, form.assigned_to_user_ids, nextOrders))
          checkSupabaseError(put, 'save task people')
          step = 'days'
          await generateInstances(newId, send.instanceDates, form.assigned_to_user_ids)
        } catch (e) {
          // The window stays open with its words. Sending again would make a second task, so the words name the door.
          setFormError(newTaskHalfSentWords(step, e, { photo: spotPhoto?.kind === 'new', lines: parseLines(linesText).length > 0 }))
          modalContext.onSaved?.(newId)
          window.dispatchEvent(new CustomEvent('checklist-item-saved'))
          return
        }
        // The photo of the spot (#328, PR 6) is filed under the task's id, so it goes now. The task is sent either way; a
        // photo that did not land says so and leaves the dialog open, since sending again would make a second task.
        if (spotPhoto?.kind === 'new') {
          const put = await putTaskSpotPhoto({ kind: 'item', id: newId }, spotPhoto.id, spotPhoto.blob)
          if ('error' in put) {
            setFormError(`The task was sent, but its photo did not save: ${put.error} Add it from Checklist → Manage → Edit.`)
            setSpotPhoto(null)
            modalContext.onSaved?.(newId)
            window.dispatchEvent(new CustomEvent('checklist-item-saved'))
            return
          }
        }
        // Task cards (#273, PR 2): the Done when… lines. The task is sent either way; a line that did not land says so
        // and leaves the dialog open, since sending again would make a second task.
        const lines = parseLines(linesText)
        if (lines.length > 0) {
          const lineErr = await writeItemLines(newId, lines, authUser.id)
          if (lineErr) {
            setFormError(`The task was sent, but its Done when… lines did not save: ${lineErr} Add them from Checklist → Manage → Edit.`)
            modalContext.onSaved?.(newId)
            window.dispatchEvent(new CustomEvent('checklist-item-saved'))
            return
          }
        }
      }
      setLinesText('')
      setAsksForPhotoPick(null)
      setSourceTag(null)
      setPlace(null)
      setTaskMap(null)
      setSpotPhoto(null)
      modalContext.onSaved?.(newId || undefined)
      if (followup && newId) {
        toast?.showToast(`Follow-up assigned to ${form.assigned_to_user_ids.map(nameOf).join(', ')}.`, 'success')
      }
      modalContext.closeModal()
      window.dispatchEvent(new CustomEvent('checklist-item-saved'))
    } catch (e) {
      // A write that throws, as a lost signal can: the reason is said, never a press that does nothing.
      setFormError(formatErrorMessage(e, 'The task was not sent.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Escape closes the window as its × does (v2.8278). It waits while a task is on its way, while a window opened over
  // this one is on top, and when a list inside the form has already taken the key to shut itself. The key stops here,
  // so a window under this one that listens for Escape too stays open.
  const escapeCloses = Boolean(modalContext?.isOpen) && canManage
  const closeModal = modalContext?.closeModal
  const isTopmost = useModalStackEntry(escapeCloses)
  useEffect(() => {
    if (!escapeCloses || !closeModal) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || submitting || !isTopmost()) return
      e.preventDefault()
      e.stopPropagation()
      closeModal?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [escapeCloses, closeModal, isTopmost, submitting])

  if (!modalContext?.isOpen) return null

  if (!canManage) return null

  const todayStr = toLocalDateString(new Date())
  const meId = authUser?.id ?? null
  const nameOf = (id: string) => taskPersonName(users.find((u) => u.id === id))
  const onlyMine = form.assigned_to_user_ids.length === 1 && form.assigned_to_user_ids[0] === meId
  // The people area (finding 479). A read that failed with nobody read says why under the faces and offers the read
  // again. A lost signal reads again by itself when it is back. Until the first read answers, the list says it is loading.
  const peopleArea = newTaskPeopleArea({ count: users.length, answered: peopleRead.answered, failed: peopleRead.failure != null })
  const peopleNote =
    peopleArea === 'failed'
      ? {
          place: 'row' as const,
          node: (
            <OfflineRetryPanel
              failure={peopleRead.failure}
              onRetry={() => setPeopleTick((t) => t + 1)}
              surface="new-task-people"
              idempotent
              busy={peopleRead.reading}
              style={{ padding: '2px 0 4px' }}
            />
          ),
        }
      : peopleArea === 'reading'
        ? {
            place: 'list' as const,
            node: (
              <p role="status" style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                {NEW_TASK_PEOPLE_READING}
              </p>
            ),
          }
        : null
  const sentence = newTaskSentence({
    meId,
    assigneeIds: form.assigned_to_user_ids,
    nameOf,
    title: form.title,
    when,
    repeatMode,
    startDate: form.start_date,
    todayStr,
    daysOfWeek: form.repeat_days_of_week,
    daysAfter: form.repeat_days_after,
    endDate: form.repeat_end_date || null,
    staysUntilDone: form.due_date ? true : form.show_until_completed,
    dueDate: when !== 'repeat' ? form.due_date || null : null,
    lineCount,
    asksForPhoto,
    tellMe: form.notify_creator_on_complete,
    tellOtherName: form.notify_on_complete_user_id ? nameOf(form.notify_on_complete_user_id) : null,
  })

  return (
    <TaskWindowShell
      titleId="checklist-add-modal-title"
      title={followup ? 'Assign follow-up' : 'New task'}
      phone={phone}
      // Above Job Detail (1004) and Edit Job (1010) so the header send-as-task buttons stack this over either
      // (v2.1529), and above a thread's window (1200) so Ask a tech… and Send as a task do too (v2.7069).
      zIndex={ADD_TASK_WINDOW_Z}
      overlayBackground={overlayBackground}
      // No close on backdrop click (v2.2742): a stray tap outside used to throw the
      // draft away. Close is the × in the header or a successful Send.
      cardTestId="checklist-add-modal-card"
      headActions={
        <>
          <button
            type="button"
            onClick={() => {
              // Navigate the page behind but keep the modal (and its draft) open, so a
              // mis-click costs nothing. The standalone /task shortcut page unmounts on
              // navigation, so it opts out and keeps the old close-then-go behavior.
              if (goToChecklistKeepsModalOpen) {
                navigate('/checklist?tab=today')
                titleInputRef.current?.focus({ preventScroll: true })
              } else {
                modalContext.closeModal()
                navigate('/checklist')
              }
            }}
            aria-label="Go to checklist"
            title="Go to checklist"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'transparent',
              border: 'none',
              padding: '0.25rem',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              lineHeight: 0,
              flexShrink: 0,
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true">
              <path d="M197.8 100.3C208.7 107.9 211.3 122.9 203.7 133.7L147.7 213.7C143.6 219.5 137.2 223.2 130.1 223.8C123 224.4 116 222 111 217L71 177C61.7 167.6 61.7 152.4 71 143C80.3 133.6 95.6 133.7 105 143L124.8 162.8L164.4 106.2C172 95.3 187 92.7 197.8 100.3zM197.8 260.3C208.7 267.9 211.3 282.9 203.7 293.7L147.7 373.7C143.6 379.5 137.2 383.2 130.1 383.8C123 384.4 116 382 111 377L71 337C61.6 327.6 61.6 312.4 71 303.1C80.4 293.8 95.6 293.7 104.9 303.1L124.7 322.9L164.3 266.3C171.9 255.4 186.9 252.8 197.7 260.4zM288 160C288 142.3 302.3 128 320 128L544 128C561.7 128 576 142.3 576 160C576 177.7 561.7 192 544 192L320 192C302.3 192 288 177.7 288 160zM288 320C288 302.3 302.3 288 320 288L544 288C561.7 288 576 302.3 576 320C576 337.7 561.7 352 544 352L320 352C302.3 352 288 337.7 288 320zM224 480C224 462.3 238.3 448 256 448L544 448C561.7 448 576 462.3 576 480C576 497.7 561.7 512 544 512L256 512C238.3 512 224 497.7 224 480zM128 440C150.1 440 168 457.9 168 480C168 502.1 150.1 520 128 520C105.9 520 88 502.1 88 480C88 457.9 105.9 440 128 440z"/>
            </svg>
          </button>
          <TaskWindowClose onClose={() => modalContext.closeModal()} />
        </>
      }
      bar={
        <TaskSendBar
          sentence={sentence.dead ? sentence.text : sentenceWithMap(sentence.text, Boolean(taskMap))}
          dead={sentence.dead}
          label={taskSendLabel({ meId, assigneeIds: form.assigned_to_user_ids, nameOf })}
          submitting={submitting}
          onSend={saveItem}
          tellMe={onlyMine ? null : form.notify_creator_on_complete}
          onTellMe={(next) => setForm((f) => ({ ...f, notify_creator_on_complete: next }))}
          error={formError}
          sendRef={saveButtonRef}
          onSendKeyDown={(e) => {
            if (e.key !== 'Tab') return
            e.preventDefault()
            if (!(e.shiftKey && focusPeopleSearchIfOpen(ASSIGN_SEARCH_ID))) titleInputRef.current?.focus()
          }}
        />
      }
    >
      {followup && (
        <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.65rem 0.8rem', marginBottom: 8, overflowWrap: 'anywhere' }}>
          <strong>{followup.label}</strong>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Choose who should follow up. Their to-do will link to this bid.
          </div>
        </div>
      )}
      {form.job ? (
        /* The job bar (v2.3751): the job a door opened with, as the pipeline row
           shows it — number pill, name, address · customer — with a door to the
           job and a × for "not about this job after all". The title box below
           holds only the task. */
        <div
          role="group"
          aria-label="Job"
          data-testid="checklist-add-job-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.4rem 0.5rem',
            marginBottom: '0.5rem',
            border: '1px solid rgba(124, 58, 237, 0.35)',
            borderRadius: 8,
            background: 'rgba(124, 58, 237, 0.08)',
          }}
        >
          <span
            aria-hidden
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 22,
              height: 22,
              borderRadius: 6,
              background: '#7c3aed',
              color: 'white',
              flexShrink: 0,
              lineHeight: 0,
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={13} height={13} fill="currentColor" aria-hidden>
              <path d="M128 96C110.3 96 96 110.3 96 128L96 544C96 561.7 110.3 576 128 576C145.7 576 160 561.7 160 544L160 416L480 416C497.7 416 512 401.7 512 384C512 379.3 511 374.8 509.1 370.8L448 256L509.1 141.2C511 137.2 512 132.7 512 128C512 110.3 497.7 96 480 96L128 96z" />
            </svg>
          </span>
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
              {form.job.number ? (
                <span
                  style={{
                    display: 'inline-block',
                    padding: '0.15rem 0.4rem',
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    lineHeight: 1.2,
                    borderRadius: 4,
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    border: form.job.trade ? '1px solid rgba(255,255,255,0.5)' : '1px solid var(--border-strong)',
                    background: form.job.trade ? form.job.trade.color : 'var(--bg-muted)',
                    color: form.job.trade ? '#fff' : 'var(--text-700)',
                  }}
                >
                  {form.job.number}
                  {form.job.trade ? ` ${form.job.trade.tag}` : ''}
                </span>
              ) : null}
              <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {form.job.name}
              </span>
            </div>
            {form.job.address || form.job.customer ? (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {[form.job.address, form.job.customer].filter(Boolean).join(' · ')}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              // Same rule as "Go to checklist": the page behind navigates, the
              // dialog and its draft stay open (the standalone /task page opts out).
              const path = form.job?.path
              if (!path) return
              if (goToChecklistKeepsModalOpen) {
                navigate(path)
                titleInputRef.current?.focus({ preventScroll: true })
              } else {
                modalContext.closeModal()
                navigate(path)
              }
            }}
            aria-label="Open the job"
            title="Open the job"
            style={{
              background: 'none',
              border: 'none',
              padding: '0.25rem 0.15rem',
              color: '#7c3aed',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            open ↗
          </button>
          <button
            type="button"
            onClick={() =>
              setForm((f) => ({
                ...f,
                job: null,
                links: f.links.filter((u) => u !== f.job?.url),
              }))
            }
            aria-label="Remove job"
            title="Not about this job"
            style={{
              background: 'none',
              border: 'none',
              padding: '0 0.25rem',
              color: 'var(--text-muted)',
              fontSize: '1.25rem',
              lineHeight: 1,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>
      ) : null}
      <div style={{ paddingBottom: 12 }}>
        <textarea
          ref={titleInputRef}
          autoFocus
          aria-label="Checklist item title"
          value={form.title}
          onChange={(e) => {
            const t = e.target.value.replace(/\n/g, ' ')
            setForm((f) => ({ ...f, title: t }))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
            if (e.key === 'Tab') {
              e.preventDefault()
              if (e.shiftKey || !focusPeopleSearchIfOpen(ASSIGN_SEARCH_ID)) saveButtonRef.current?.focus()
            }
          }}
          rows={2}
          placeholder={form.job ? 'What needs doing on this job?' : 'What needs to be done?'}
          style={TASK_WORDS_BOX_STYLE}
        />
      </div>
      <TaskFormRows
        key={rowsKey}
        value={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        when={when}
        onWhen={setWhen}
        repeatMode={repeatMode}
        onRepeatMode={setRepeatMode}
        linesText={linesText}
        onLinesText={setLinesText}
        linesHint={DONE_WHEN_HINT.add}
        asksForPhoto={asksForPhoto}
        onAsksForPhoto={setAsksForPhotoPick}
        place={place}
        onPlace={setPlace}
        map={taskMap}
        onMap={setTaskMap}
        mapWords={form.title}
        spotPhoto={spotPhoto}
        onSpotPhoto={setSpotPhoto}
        busy={submitting}
        users={users}
        peopleNote={peopleNote}
        meId={meId}
        recentIds={recentAssigneeIds}
        seatIds={followup ? users.filter(u => u.role === 'assistant').map(u => u.id) : seatIds}
        soloSelfRule
        canSeeReach={canSeeReach}
        pushEnabledIds={pushEnabledIds}
        phone={phone}
        todayStr={todayStr}
        searchId={ASSIGN_SEARCH_ID}
        onSearchTab={(shift) => (shift ? titleInputRef.current : saveButtonRef.current)?.focus()}
        onLinkToken={(i) => {
          const input = titleInputRef.current
          if (!input) return
          const start = input.selectionStart ?? form.title.length
          const end = input.selectionEnd ?? form.title.length
          const placeholder = `[${i + 1}]`
          const newTitle = form.title.slice(0, start) + placeholder + form.title.slice(end)
          setForm((f) => ({ ...f, title: newTitle }))
          setTimeout(() => {
            input.focus()
            const pos = start + placeholder.length
            input.setSelectionRange(pos, pos)
          }, 0)
        }}
        initialOpen={rowsOpen}
        // What the rows open through a portal, the notify list and the place sheet, sits over this window (v2.7069).
        pickerZIndex={ADD_TASK_PICKER_Z}
      />
    </TaskWindowShell>
  )
}
