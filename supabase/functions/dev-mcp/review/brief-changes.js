import { hash, withHistory } from './evidence-store.js'

// Checkpoints contain fingerprints only. Always recompute access and warnings.
// Compare returned sections rather than treating truncated pages as an audit log.
const sections = [
  'parties',
  'reviewed_sources',
  'bids',
  'contracts',
  'changes',
  'finances',
  'legal',
  'liens',
  'mail',
  'activity',
  'drive',
  'case_history',
  'verification',
  'conflicts',
  'warnings',
  'decisions',
  'responsibility',
  'job',
  'coverage_gaps',
]
const keep = new Set([
  'conflicts',
  'warnings',
  'decisions',
  'responsibility',
  'job',
  'coverage_gaps',
])
export async function compareBrief(report, identity, parts, changes, base) {
  const key = hash(['brief-v1', [...new Set(parts)].sort()])
  const stamp = report.as_of
  const versions = {}
  for (const name of sections) {
    const value = report[name]
    if (name === 'verification' && value) {
      const { checked_at, property, ...rest } = value
      versions[name] = hash({
        ...rest,
        property: property.map((row) =>
          row.as_of === checked_at ? { ...row, as_of: null } : row,
        ),
      })
    } else versions[name] = hash([value])
  }
  const summary = await withHistory(
    identity,
    report.job.id,
    async (state) => {
      state.briefs ??= {}
      const prev = state.briefs[key]
      const changed = sections.filter(
        (k) => prev && prev.versions[k] !== versions[k],
      )
      if (prev && prev.at >= stamp)
        throw Error('Another review finished first. Retry to compare results.')
      const coverage_changed = !!prev && changed.includes('coverage_gaps')
      const flags = [...new Set((report.conflicts ?? []).map((x) => x.code))]
      const unconfirmed = (prev?.flags ?? []).filter(
        (code) => !flags.includes(code),
      )
      state.briefs[key] = { at: stamp, versions, flags }
      return {
        mode: !prev ? 'baseline' : changes ? 'changes' : 'full',
        previous: prev?.at,
        changed,
        coverage_changed,
        previous_flags_not_reproduced: unconfirmed,
        scope:
          'Visible brief sections with the same parts. Missing rows can reflect access or incomplete reads. For individual changes run search_job_evidence with changes_only.',
      }
    },
    base,
  )
  if (summary.mode === 'changes') {
    const focus = {
      open: report.finances?.desk_open,
      affidavit: report.liens?.affidavit,
      retainage: report.liens?.retainage,
      notice_months: report.liens?.notice_months,
      upcoming: report.legal?.upcoming,
      earlier_unconfirmed: report.legal?.earlier_unconfirmed,
    }
    report.priority = focus
    if (summary.coverage_changed)
      report.coverage_report +=
        ' Source coverage changed. Differences may reflect unavailable records.'
    if (summary.previous_flags_not_reproduced.length)
      report.coverage_report +=
        ' Previous flags were not reproduced. Verify before treating them as resolved.'
    for (const name of sections)
      if (!keep.has(name) && !summary.changed.includes(name))
        delete report[name]
    if (!report.mail)
      report.coverage_report = report.coverage_report.replace(
        /\d+ of (\d+) grouped headers shown\./,
        '0 of $1 grouped headers returned in this change scan.',
      )
    report.coverage_report +=
      ' Changes since ' +
      summary.previous +
      ' for visible sections. ' +
      summary.changed.length +
      ' sections changed. Unchanged details omitted.'
  } else
    report.coverage_report +=
      summary.mode === 'baseline'
        ? ' Initial brief checkpoint.'
        : ' Full review with comparison.'
  return { ...report, review: summary }
}
