import { createContext, useContext, useState, useCallback } from 'react'
import type { BidFollowupTask } from '../lib/bids/bidFollowupTask'
import type { ChecklistJobPreset } from '../lib/checklistJobPreset'
import type { TaskPlaceDraft } from '../lib/tasks/taskPlace'

export type ChecklistAddModalPreset = {
  title: string
  links: string[]
  /** The job a "send this job as a task" door opened with (v2.3751): the dialog shows it as a bar and composes the stored title on Send. */
  job?: ChecklistJobPreset | null
  /** A bid follow-up opens without a recipient and adds the bid link on Send. */
  bidFollowup?: BidFollowupTask
  /** Which When the window opens on (v2.5825): the Physical inbox deck's Comes back opens it on repeat. */
  when?: 'today' | 'date' | 'repeat'
  /** The Done when… lines the window opens with, one a line, for a card written for one specific thing (the Bridge's What to do now, punch list #334). */
  doneWhen?: string[]
  /** Whether the card asks for a photo at the finish. Absent: the window's own rule (on once lines are written). An office call has no photo to take. */
  asksForPhoto?: boolean
  /** The key of the one thing the card is made for (the Bridge's to-do key), kept on the card as `source_tag` so the page that made it finds it again (punch list #334, PR 12). */
  sourceTag?: string | null
  /** The place the window opens with (punch list #369): a follow-up starts at the place of the task it follows. */
  place?: TaskPlaceDraft | null
  /** Who hears when the task is done, lit in the Add row as *Tell someone else* (punch list #369): a follow-up tells the first task's giver. */
  tellUserId?: string | null
}

export type ChecklistAddModalOpenOptions = {
  assigneeUserId?: string | null
  preset?: ChecklistAddModalPreset | null
  /** Called after a task is successfully saved (before the modal closes), with the new item's id (v2.5818). */
  onSaved?: ((createdItemId?: string) => void) | null
}

type ChecklistAddModalContextValue = {
  /** Pass a user id string (legacy), or options with optional preset / assigneeUserId / onSaved. */
  openAddModal: (arg?: string | ChecklistAddModalOpenOptions) => void
  closeModal: () => void
  isOpen: boolean
  initialAssigneeUserId: string | null
  initialPreset: ChecklistAddModalPreset | null
  /** Invoke from the modal's save handler so openers can react to a successful save. */
  onSaved: ((createdItemId?: string) => void) | null
}

const ChecklistAddModalContext = createContext<ChecklistAddModalContextValue | null>(null)

export function ChecklistAddModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [initialAssigneeUserId, setInitialAssigneeUserId] = useState<string | null>(null)
  const [initialPreset, setInitialPreset] = useState<ChecklistAddModalPreset | null>(null)
  // Stored via the functional setState form so the callback itself isn't treated as an updater.
  const [onSavedCb, setOnSavedCb] = useState<((createdItemId?: string) => void) | null>(null)

  const openAddModal = useCallback((arg?: string | ChecklistAddModalOpenOptions) => {
    if (typeof arg === 'string') {
      setInitialAssigneeUserId(arg || null)
      setInitialPreset(null)
      setOnSavedCb(null)
    } else if (arg != null && typeof arg === 'object') {
      setInitialAssigneeUserId(arg.assigneeUserId ?? null)
      setInitialPreset(arg.preset ?? null)
      setOnSavedCb(() => arg.onSaved ?? null)
    } else {
      setInitialAssigneeUserId(null)
      setInitialPreset(null)
      setOnSavedCb(null)
    }
    setIsOpen(true)
  }, [])
  const closeModal = useCallback(() => {
    setIsOpen(false)
    setInitialAssigneeUserId(null)
    setInitialPreset(null)
    setOnSavedCb(null)
  }, [])

  return (
    <ChecklistAddModalContext.Provider
      value={{ openAddModal, closeModal, isOpen, initialAssigneeUserId, initialPreset, onSaved: onSavedCb }}
    >
      {children}
    </ChecklistAddModalContext.Provider>
  )
}

export function useChecklistAddModal(): ChecklistAddModalContextValue | null {
  return useContext(ChecklistAddModalContext)
}
