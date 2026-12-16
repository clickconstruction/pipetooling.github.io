import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { isAssistantLike } from '../lib/subcontractorLikeRole'
import { HELP_GUIDES } from '../lib/helpGuideRegistry'
import { HELP_GUIDE_URL_PARAM as GUIDE_PARAM } from '../lib/helpGuideUrlParam'
import { currentHelpGuideSlug } from '../lib/helpGuideFormerSlugs'
import {
  groupGuidesByCategory,
  guideIsRelevantForRole,
  helpGuideQuestionTitle,
  type HelpGuide,
} from '../lib/helpGuides'
import { searchHelpGuides } from '../lib/helpGuideSearch'
import { helpGuideMarkdownToSafeHtml } from '../lib/helpGuideHtml'
import { applyHeadingAnchors, guideLanding, headingWithAnchor } from '../lib/helpGuideAnchors'
import { recordNavClick } from '../lib/navClickTelemetry'
import { GUIDE_DOOR_PARAM, guideOpenEvent, type GuideDoor } from '../lib/guideOpenTelemetry'
import { displayLabelForUserRole } from '../lib/userRoleDisplay'
import { guideLensRoleLabel, guideLensRolesFor } from '../lib/roleGuideLens'
import type { UserRole } from '../hooks/useAuth'
import { HelpGuideFeedbackForm } from '../components/HelpGuideFeedbackForm'
import { useToastContext } from '../contexts/ToastContext'
import { APP_ORIGIN } from '../lib/appOrigin'
import { helpShareUrl } from '../lib/helpShareCard'
import { EmptyState } from './EmptyState'
import { emptyWords, emptyWordsWithPress } from '../lib/emptyWords'

/**
 * The "How do I…" guide browser — list, search, per-category grouping, and
 * the article viewer with feedback. Extracted verbatim from src/pages/Help.tsx
 * so Settings → Guides can render the same browser (the /help page stays a
 * thin wrapper). Selected guide syncs to the `g` URL param on both surfaces,
 * so guide deep links keep working everywhere.
 */


const cardStyle: React.CSSProperties = {
  border: '1px solid var(--border)',
  borderRadius: 8,
  background: 'var(--surface)',
  padding: '1rem',
}

const guideRowStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.6rem 0.75rem',
  border: '1px solid var(--border)',
  borderRadius: 6,
  background: 'var(--surface)',
  cursor: 'pointer',
  marginBottom: '0.5rem',
}

const categoryChipStyle: React.CSSProperties = {
  display: 'inline-block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: 'var(--text-600)',
  background: 'var(--bg-muted)',
  border: '1px solid var(--border)',
  borderRadius: 999,
  padding: '0.15rem 0.6rem',
}

export function GuideBrowser({ autoFocusSearch = false }: { autoFocusSearch?: boolean }) {
  const { user, role } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  // The address's `#heading`, as the router holds it: the scroll below reads it, and a rewrite of the address keeps it.
  const { hash: addressHash } = useLocation()
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  /** Role lens: null = my normal view; a role = "show me what THEY see". */
  const [lensRole, setLensRole] = useState<UserRole | null>(null)
  const lensRoles = guideLensRolesFor(role)

  // A renamed guide's old address still opens it (v2.7050): the slug read here is the one that answers today.
  const askedSlug = searchParams.get(GUIDE_PARAM)
  const selectedSlug = askedSlug ? currentHelpGuideSlug(askedSlug) : null
  const selectedGuide = selectedSlug
    ? HELP_GUIDES.find((g) => g.slug === selectedSlug) ?? null
    : null

  // One row per open (punch list #187 PR 1, v2.5897): `guide_opened` with the door the address names
  // (`?via=`), or `guide_missing` for a slug no guide answers. The slug is the key, so a re-render and
  // React's double effect never write twice, and the door is then taken off the address: a copied
  // address carries the guide, not the press that opened it for someone else. An old slug leaves the
  // address the same way (v2.7050), so the address a person copies carries the name that lasts.
  // The rewrite keeps the address's `#heading` (finding 1091): `setSearchParams` writes the search alone and
  // drops it, so a link to a heading of another guide opened the guide and never reached the heading.
  const recordedOpen = useRef<string | null>(null)
  useEffect(() => {
    if (!selectedSlug) {
      recordedOpen.current = null
      return
    }
    if (recordedOpen.current === selectedSlug) return
    recordedOpen.current = selectedSlug
    const ev = guideOpenEvent(selectedSlug, selectedGuide !== null, searchParams.get(GUIDE_DOOR_PARAM))
    recordNavClick(user?.id, role, ev.control, ev.target)
    const renamed = askedSlug !== selectedSlug
    if (searchParams.has(GUIDE_DOOR_PARAM) || renamed) {
      const next = new URLSearchParams(searchParams)
      next.delete(GUIDE_DOOR_PARAM)
      if (renamed) next.set(GUIDE_PARAM, selectedSlug)
      const search = next.toString()
      navigate({ search: search ? `?${search}` : '', hash: addressHash }, { replace: true })
    }
  }, [askedSlug, selectedSlug, selectedGuide, searchParams, navigate, addressHash, user?.id, role])

  // Office roles already see everything; the toggle only matters for scoped roles.
  const seesAllByDefault =
    role === null || role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  const visibleGuides = useMemo(() => {
    if (lensRole) return HELP_GUIDES.filter((g) => guideIsRelevantForRole(g, lensRole))
    return showAll || seesAllByDefault
      ? HELP_GUIDES
      : HELP_GUIDES.filter((g) => guideIsRelevantForRole(g, role))
  }, [lensRole, showAll, seesAllByDefault, role])

  const searchResult = useMemo(() => searchHelpGuides(query, visibleGuides), [query, visibleGuides])
  const guidesBySlug = useMemo(() => new Map(HELP_GUIDES.map((g) => [g.slug, g])), [])
  const grouped = useMemo(() => groupGuidesByCategory(visibleGuides), [visibleGuides])

  const { showToast } = useToastContext()
  async function copyShareLink(slug: string) {
    const url = helpShareUrl(APP_ORIGIN, slug)
    try {
      await navigator.clipboard.writeText(url)
      showToast('Share link copied — it previews as this guide when you text it', 'success')
    } catch {
      showToast(`Copy this link: ${url}`, 'info')
    }
  }
  const articleHtml = useMemo(
    () => (selectedGuide ? helpGuideMarkdownToSafeHtml(selectedGuide.body) : ''),
    [selectedGuide],
  )
  // Heading anchors (v2.3594): the sanitizer strips ids, so they are stamped on the rendered
  // article, and a `#fragment` on the address (the Lien desk's § Rules door) scrolls to it.
  // A guide opened with no heading starts at its top (what followed finding 1091): nothing else moves the page, so
  // a press far down the list or far down another guide left the reader partway down the new one.
  const articleRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  /** The guide the last draw showed: `undefined` before any draw, `null` for the list. */
  const drawnSlug = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const before = drawnSlug.current
    drawnSlug.current = selectedSlug
    const root = articleRef.current
    if (!root || !articleHtml) return
    applyHeadingAnchors(root)
    const heading = headingWithAnchor(root, addressHash.replace(/^#/, ''))
    const frame = frameRef.current
    const landing = guideLanding({
      heading: heading !== null,
      firstDraw: before === undefined,
      sameGuide: before === selectedSlug,
      topAboveView: (frame?.getBoundingClientRect?.().top ?? 0) < 0,
    })
    if (landing === 'heading') heading?.scrollIntoView?.({ block: 'start' })
    else if (landing === 'top') frame?.scrollIntoView?.({ block: 'start' })
  }, [articleHtml, addressHash, selectedSlug])

  /** A heading of the guide (v2.4868) rides as the address's `#fragment`, which the effect above scrolls to. */
  function openGuide(slug: string, anchor?: string | null, door: GuideDoor = 'list') {
    const next = new URLSearchParams(searchParams)
    next.set(GUIDE_PARAM, slug)
    next.set(GUIDE_DOOR_PARAM, door)
    if (anchor) navigate({ search: `?${next.toString()}`, hash: `#${anchor}` })
    else setSearchParams(next)
  }

  function backToList() {
    const next = new URLSearchParams(searchParams)
    next.delete(GUIDE_PARAM)
    next.delete(GUIDE_DOOR_PARAM)
    setSearchParams(next)
  }

  function renderGuideRow(guide: HelpGuide) {
    return (
      <button key={guide.slug} type="button" style={guideRowStyle} onClick={() => openGuide(guide.slug, null, searchResult.normalizedQuery ? 'search' : 'list')}>
        <span style={{ fontWeight: 600 }}>
          <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>…</span>
          {guide.title.trim()}?
        </span>
        {guide.roles !== 'all' && (
          <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {guide.roles.map((r) => displayLabelForUserRole(r)).join(', ')}
          </span>
        )}
      </button>
    )
  }

  if (selectedGuide) {
    return (
      <div ref={frameRef} data-guide-frame={selectedGuide.slug} style={{ maxWidth: 720, margin: '0 auto', scrollMarginTop: '4.5rem' }}>
        <button
          type="button"
          onClick={backToList}
          style={{ background: 'none', border: 'none', color: 'var(--text-link)', cursor: 'pointer', padding: 0, marginBottom: '0.75rem', fontSize: '0.875rem' }}
        >
          ← Back to guides
        </button>
        <div style={cardStyle}>
          <div style={{ marginBottom: '0.75rem' }}>
            <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.35rem' }}>{helpGuideQuestionTitle(selectedGuide.title)}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={categoryChipStyle}>{selectedGuide.category}</span>
              {/* The share link (v2.3147): /g/<slug>/ unfurls as the guide's own card in a text or a chat. */}
              <button
                type="button"
                onClick={() => void copyShareLink(selectedGuide.slug)}
                title="Copy a link that previews as this guide's card when you text or paste it"
                style={{ padding: '0.15rem 0.55rem', fontSize: '0.75rem', fontWeight: 600, background: 'transparent', color: 'var(--text-link)', border: '1px solid var(--border-strong)', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Copy share link
              </button>
            </div>
          </div>
          <div
            ref={articleRef}
            className="help-guide-body"
            style={{ fontSize: '0.9375rem', lineHeight: 1.6, color: 'var(--text-700)' }}
            onClick={(e) => {
              // A guide-to-guide link (`/help/<slug>` in the markdown) comes through
              // helpGuideHtml as `a[data-guide]`; open it in place instead of reloading.
              const link = (e.target as HTMLElement).closest('a[data-guide], a[data-app], a[data-anchor]')
              // v2.4529: a link to a heading of this guide (`[The month rule](#the-month-rule)`) scrolls to it.
              const anchor = link?.getAttribute('data-anchor')
              if (anchor) {
                e.preventDefault()
                if (articleRef.current) headingWithAnchor(articleRef.current, anchor)?.scrollIntoView?.({ block: 'start' })
                return
              }
              const slug = link?.getAttribute('data-guide')
              if (slug) {
                e.preventDefault()
                openGuide(slug, link?.getAttribute('data-guide-anchor'), 'guide')
                return
              }
              // v2.4290: a link to a page of the app (`/settings?…`, `/jobs?…`) — the router, not a reload.
              const appPath = link?.getAttribute('data-app')
              if (appPath && appPath.startsWith('/') && !appPath.startsWith('//')) {
                e.preventDefault()
                navigate(appPath)
              }
            }}
            dangerouslySetInnerHTML={{ __html: articleHtml }}
          />
          <HelpGuideFeedbackForm guideSlug={selectedGuide.slug} />
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.6rem' }}>How do I…</h1>
      <p style={{ margin: '0 0 0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        Type what you want to do and the guide pulls up.
      </p>
      {selectedSlug && !selectedGuide && (
        <p style={{ fontSize: '0.875rem', color: 'var(--text-amber-700)', background: 'var(--bg-amber-tint)', border: '1px solid var(--border-amber)', borderRadius: 6, padding: '0.5rem 0.75rem' }}>
          That guide wasn't found — it may have been renamed. Browse or search below.
        </p>
      )}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="…clock in on a job? bill a customer? file a report?"
        aria-label="How do I…"
        autoFocus={autoFocusSearch}
        style={{ width: '100%', padding: '0.7rem 0.85rem', border: '1px solid var(--border-strong)', borderRadius: 8, marginBottom: '0.75rem', boxSizing: 'border-box', fontSize: '1rem' }}
      />
      {!seesAllByDefault && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '0.75rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          Show guides for all roles
        </label>
      )}
      {lensRoles.length > 0 && (
        <div style={{ marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-faint)' }}>Viewing guides for:</span>
            <button
              type="button"
              onClick={() => setLensRole(null)}
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                borderRadius: 999,
                padding: '0.15rem 0.6rem',
                cursor: 'pointer',
                border: '1px solid var(--border)',
                background: lensRole === null ? 'var(--bg-blue-tint)' : 'var(--surface)',
                color: lensRole === null ? 'var(--text-link)' : 'var(--text-muted)',
              }}
            >
              Everything
            </button>
            {lensRoles.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setLensRole((prev) => (prev === r ? null : r))}
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  borderRadius: 999,
                  padding: '0.15rem 0.6rem',
                  cursor: 'pointer',
                  border: '1px solid var(--border)',
                  background: lensRole === r ? 'var(--bg-blue-tint)' : 'var(--surface)',
                  color: lensRole === r ? 'var(--text-link)' : 'var(--text-muted)',
                }}
              >
                {guideLensRoleLabel(r)}
              </button>
            ))}
          </div>
          {lensRole && (
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', background: 'var(--bg-blue-tint)', color: 'var(--text-link)', borderRadius: 6, padding: '0.4rem 0.6rem' }}>
              Showing the guides a {guideLensRoleLabel(lensRole)} sees on their Help page.
            </p>
          )}
        </div>
      )}

      {searchResult.normalizedQuery ? (
        <div>
          {searchResult.matches.length === 0 ? (
            <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'guides', query }), { onPress: () => setQuery('') })} />
          ) : (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 0.5rem' }}>
              {`${searchResult.matches.length} matching guide${searchResult.matches.length === 1 ? '' : 's'}`}
            </p>
          )}
          {searchResult.matches.map((m) => {
            const guide = guidesBySlug.get(m.slug)
            return guide ? renderGuideRow(guide) : null
          })}
        </div>
      ) : (
        grouped.map((section) => (
          <div key={section.category} style={{ marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 0.5rem' }}>
              {section.category}
            </h2>
            {section.guides.map(renderGuideRow)}
          </div>
        ))
      )}
    </div>
  )
}
