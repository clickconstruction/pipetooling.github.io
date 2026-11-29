import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { KEPT_WINDOW_SETTINGS_HREF, KEPT_WINDOW_WORDS } from '../../lib/contracts/keptPaperWindow'
import { JOB_BUILD_DOOR_WORDS as W, jobBuildOnJobWords, type JobBuildDoor, type JobBuildPaper } from '../../lib/jobs/jobBuildDoor'
import ResponsiveModalShell from '../ResponsiveModalShell'

const muted: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }
const head: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }
const pick: CSSProperties = { fontFamily: 'inherit', textAlign: 'left', minHeight: 44, padding: '0.5rem 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }
const linkPress: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--text-link)', fontWeight: 600, fontSize: '0.875rem' }

/**
 * What **Build one from settings** opens on a job when it cannot go straight to one paper's settings (punch list
 * #439): which of several built papers, a line that the job has the paper already, or, with no paper built from
 * settings in the library, what one takes, the door to where it is made and the road that works today.
 */
export function JobBuildDoorWindow({ door, onPick, onClose, zIndex }: { door: Exclude<JobBuildDoor, { kind: 'open' }>; onPick: (paper: JobBuildPaper) => void; onClose: () => void; zIndex?: number }) {
  return (
    <ResponsiveModalShell title={W.title} onRequestClose={onClose} maxWidthDesktop={560} zIndex={zIndex}>
      <div style={{ display: 'grid', gap: '0.6rem', padding: '0.25rem 0 0.75rem' }} data-testid="job-build-door" data-door={door.kind}>
        {door.kind === 'choose' ? (
          <>
            <p style={head}>{W.pick}</p>
            {door.papers.map((p) => (
              <button key={p.bookDocumentId} type="button" style={pick} onClick={() => onPick(p)}>
                {p.paperName}
              </button>
            ))}
          </>
        ) : door.kind === 'on-job' ? (
          <p style={head}>{jobBuildOnJobWords(door.names)}</p>
        ) : (
          <>
            <p style={head}>{KEPT_WINDOW_WORDS.none}</p>
            <p style={muted}>{KEPT_WINDOW_WORDS.noneTakes}</p>
            <p style={muted}>{KEPT_WINDOW_WORDS.noneWording}</p>
            <div>
              <Link to={KEPT_WINDOW_SETTINGS_HREF} target="_blank" rel="noopener noreferrer" style={linkPress}>
                {KEPT_WINDOW_WORDS.openSettings}
              </Link>
            </div>
            <p style={muted}>{W.byHand}</p>
          </>
        )}
      </div>
    </ResponsiveModalShell>
  )
}

export default JobBuildDoorWindow
