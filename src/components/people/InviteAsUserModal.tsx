import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import {
  inviteAddressProblem,
  inviteFailedWords,
  invitePlan,
  invitePreview,
  inviteSentWords,
  inviteStepWorkingLabel,
  inviteTemplateFrom,
  type InvitePerson,
  type InviteStep,
  type InviteTemplate,
} from '../../lib/people/inviteWindow'
import { loadInviteTemplate, runInvitePlan } from '../../lib/people/inviteWindowIo'
import { normalizeSignInEmail } from '../../../supabase/functions/_shared/signInEmailChange'
import { ChangeableValue, ValueLine, ValueLines, ValuesInPlaceOff, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { BTN_AMBER, BTN_BLUE, BTN_QUIET, DESK_EDITOR_Z, deskBtn } from '../personDesk/personDeskShared'

/**
 * Invite as user (v2.9262): the one window behind the press, on a person's sheet and on their Users row.
 *
 * It draws the invite as the person will get it, with its From, To and Subject, before anything is sent. The To
 * line is theirs to change right there. One press then does what is owed in order: restore an archived roster
 * row, save a changed address on it, send the invite. The button names every act and says which one is running.
 * A failure stands in the window with its reason, what was done stays done, and the press is live again.
 *
 * A dev alone opens it: `invite-user` refuses anyone else and only a dev reads the saved template.
 */
export function InviteAsUserModal({
  person,
  onClose,
  onSent,
  onChanged,
  onBringBack,
}: {
  person: InvitePerson
  onClose: () => void
  /** The invite went. The window has closed itself. */
  onSent: (sent: { email: string; userId: string | null; done: InviteStep[] }) => void
  /** A step changed the person (a restore, a saved address) and the send then failed: the screen behind reads again. */
  onChanged?: () => void
  /** Opens Bring back… for a person whose employment ended. Left out where the viewer may not bring back. */
  onBringBack?: () => void
}) {
  const { showToast } = useToastContext()
  // The person as they now stand: a restore or a saved address that landed before a failed send is kept here.
  const [current, setCurrent] = useState<InvitePerson>(person)
  const [draft, setDraft] = useState<string>(normalizeSignInEmail(person.email))
  const [template, setTemplate] = useState<InviteTemplate | null>(null)
  const [templateUnread, setTemplateUnread] = useState(false)
  const [busyStep, setBusyStep] = useState<InviteStep | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    let on = true
    void loadInviteTemplate(supabase)
      .then((t) => {
        if (!on) return
        setTemplate(t.template)
        setTemplateUnread(t.unread)
      })
      .catch(() => {
        if (!on) return
        setTemplate(inviteTemplateFrom(null))
        setTemplateUnread(true)
      })
    return () => {
      on = false
    }
  }, [])

  const plan = useMemo(() => invitePlan(current, draft), [current, draft])
  const preview = useMemo(
    () => (template ? invitePreview({ template, name: current.name, email: draft, role: plan.role }) : null),
    [template, current.name, draft, plan.role],
  )

  function close() {
    if (!busy) onClose()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function run() {
    if (busy || plan.hold) return
    setBusy(true)
    setFailure(null)
    setBusyStep(plan.steps[0] ?? 'send')
    const result = await runInvitePlan(supabase, {
      person: current,
      plan,
      redirectTo: `${window.location.origin}/accept-invite`,
      onStep: (step) => setBusyStep(step),
    })
    setBusy(false)
    setBusyStep(null)
    if (result.ok) {
      showToast(inviteSentWords(result.email, result.done), 'success')
      onSent({ email: result.email, userId: result.userId, done: result.done })
      onClose()
      return
    }
    setFailure(inviteFailedWords(result.done, result.failed, result.reason))
    if (result.done.length > 0) {
      setCurrent((c) => ({
        ...c,
        archived: result.done.includes('restore') ? false : c.archived,
        email: result.done.includes('save_address') ? plan.email : c.email,
      }))
      onChanged?.()
    }
  }

  const name = current.name.trim() || 'this person'
  const title = `Invite ${name}`
  const dead = busy || plan.hold != null || template == null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-invite-window
      style={{ position: 'fixed', inset: 0, zIndex: DESK_EDITOR_Z, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: 'var(--app-top-chrome, 0px)' }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div style={{ background: 'var(--surface)', borderRadius: 8, width: 'min(600px, 96vw)', maxHeight: 'min(92vh, 100%)', display: 'flex', flexDirection: 'column', boxShadow: '0 16px 40px rgba(0,0,0,0.25)', overflow: 'hidden' }}>
        <div style={{ padding: '0.85rem 1rem 0.6rem', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-strong)' }}>{title}</h2>
            <button type="button" aria-label="Close" onClick={close} disabled={busy} style={{ marginLeft: 'auto', border: 'none', background: 'none', cursor: busy ? 'not-allowed' : 'pointer', fontSize: '1.25rem', color: 'var(--text-muted)' }}>
              ×
            </button>
          </div>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>This makes their login. They get the email below and set their own password from its link.</p>
        </div>

        <div style={{ padding: '0.8rem 1rem', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: '0.7rem', fontSize: '0.8125rem' }}>
          {plan.hold?.kind === 'ended' ? (
            <div role="status" style={NOTE}>
              <span style={{ flex: '1 1 14rem', minWidth: 0 }}>{plan.hold.words}</span>
              {onBringBack ? (
                <button type="button" style={BTN_AMBER} onClick={() => { onClose(); onBringBack() }}>
                  Bring back…
                </button>
              ) : null}
            </div>
          ) : current.archived && plan.hold?.kind !== 'has_account' ? (
            <div role="status" style={NOTE}>
              <span>They are archived. The press below restores them to the roster first, then sends the invite.</span>
            </div>
          ) : null}

          <div data-invite-preview style={{ border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
            <div style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
              <ValuesInPlaceOff off={busy}>
                <ValueLines>
                  <ValueLine label="From">
                    <WorkedOutValue>{preview?.from ?? '…'}</WorkedOutValue>
                  </ValueLine>
                  <ValueLine label="To">
                    <ChangeableValue
                      text={draft || 'no address yet'}
                      label="their email"
                      type="text"
                      value={draft}
                      check={inviteAddressProblem}
                      hint="The invite goes here. It becomes the address they sign in with."
                      onKeep={(v) => {
                        setFailure(null)
                        setDraft(normalizeSignInEmail(v))
                      }}
                    />
                  </ValueLine>
                  <ValueLine label="Subject">
                    <WorkedOutValue>{preview?.subject ?? '…'}</WorkedOutValue>
                  </ValueLine>
                </ValueLines>
              </ValuesInPlaceOff>
            </div>
            <div data-invite-body style={{ padding: '0.75rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--text-strong)', lineHeight: 1.5 }}>
              {preview ? preview.body : 'Reading the saved words…'}
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {templateUnread
              ? 'The saved words could not be read. These are the built-in words, and the email may differ.'
              : 'The words come from Settings → Templates → Invitation Email. The link is made when the invite is sent.'}
          </p>

          {failure ? (
            <p role="alert" style={{ margin: 0, color: 'var(--text-red-600)', fontWeight: 600 }}>
              {failure}
            </p>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', justifyContent: 'flex-end', padding: '0.7rem 1rem', background: 'var(--bg-subtle)', borderTop: '1px solid var(--border)', fontSize: '0.8125rem' }}>
          {plan.hold && plan.hold.kind !== 'ended' ? <span style={{ flex: '1 1 12rem', minWidth: 0, color: 'var(--text-muted)' }}>{plan.hold.words}</span> : null}
          <button type="button" style={deskBtn(BTN_QUIET, busy)} disabled={busy} onClick={close}>
            Cancel
          </button>
          <button type="button" style={deskBtn(BTN_BLUE, dead)} disabled={dead} onClick={() => void run()}>
            {busy && busyStep ? inviteStepWorkingLabel(busyStep) : plan.buttonLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

const NOTE = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '0.45rem 0.75rem',
  background: 'var(--bg-amber-tint)',
  border: '1px solid #f59e0b',
  borderRadius: 6,
  padding: '0.45rem 0.65rem',
  color: 'var(--text-amber-800)',
} as const
