import { useBodyScrollLock } from '../../src/hooks/useBodyScrollLock'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Layers3,
  LockKeyhole,
  Plus,
  RotateCcw,
  Search,
  SquareArrowOutUpRight,
  Tag,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import {
  addLine,
  extended,
  needed,
  newRate,
  removeLine,
  tools,
  updateRate,
  type Sheet,
  type Target,
  type Tool,
} from './worksheet'
import './worksheet.css'

const icons = [ClipboardList, Layers3, Tag]
const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})
const money = (n: number | null) => (n === null ? '—' : currency.format(n))
export function Shortcuts({
  launch,
  dirty,
}: {
  launch: (t: Tool) => void
  dirty: boolean
}) {
  return (
    <div className="jumpTools">
      {tools.map((tool, i) => {
        const Icon = icons[i]!
        return (
          <button key={tool} onClick={() => launch(tool)}>
            <Icon />
            {tool}
          </button>
        )
      })}
      {dirty && (
        <small>
          <Check />
          Local edits · Reopen to review
        </small>
      )}
    </div>
  )
}

function Amount({
  value,
  label,
  set,
  optional = false,
}: {
  value: number | null
  label: string
  set: (n: number | null) => void
  optional?: boolean
}) {
  const [typing, edit] = useState<string | null>(null)
  return (
    <input
      autoComplete="off"
      aria-label={label}
      type="number"
      inputMode="decimal"
      step="any"
      min="0"
      placeholder={optional ? 'Unpriced' : '0'}
      value={typing ?? value ?? ''}
      onChange={(e) => {
        const s = e.target.value
        edit(s)
        if (s === '' && optional) set(null)
        else if (s !== '' && Number.isFinite(+s) && +s >= 0) set(+s)
      }}
      onBlur={() => edit(null)}
    />
  )
}
type Props = {
  target: Target
  start: Tool
  version: number
  drafts: Record<number, Sheet>
  change: (version: number, next: Sheet | null) => void
  select: (v: number) => void
  close: () => void
}
export function Worksheet({
  target,
  start,
  version,
  drafts,
  change,
  select,
  close,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [tool, switchTo] = useState(start)
  const [query, search] = useState('')
  const [book, pick] = useState(0)
  const [confirm, ask] = useState<'reset' | number | null>(null)
  const typingField = useRef<Element | null>(null)
  const [undo, remember] = useState<{ before: Sheet | null } | null>(null)
  const [revision, refresh] = useState(0)
  const sheet = drafts[version] ?? target.sheets[version]!
  const pricing = sheet.books[book]
  const isParts = tool === 'Takeoffs'
  const isPricing = tool === 'Pricing'
  const all = isParts ? sheet.parts : sheet.counts
  const indices = all
    .map((_, i) => i)
    .filter((i) => {
      const row = sheet.counts[i],
        part = sheet.parts[i]
      const terms = isParts
        ? [
            part?.name,
            part?.countIndex != null ? sheet.counts[part.countIndex]?.name : '',
          ]
        : [
            row?.name,
            row?.tag,
            row?.group,
            row?.page,
            isPricing ? pricing?.rates[i]?.source : '',
          ]
      return terms.join(' ').toLowerCase().includes(query.toLowerCase().trim())
    })
  useBodyScrollLock(true)
  useEffect(() => {
    const element = dialog.current!
    const original = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (original instanceof HTMLElement)
        original.focus({ preventScroll: true })
    }
  }, [])
  function edit(fn: (s: Sheet) => void) {
    const next = structuredClone(sheet)
    fn(next)
    const active = document.activeElement
    if (!(active instanceof HTMLInputElement) || typingField.current !== active)
      remember({ before: drafts[version] ?? null })
    typingField.current = active
    change(version, next)
  }
  function clearSearch() {
    search('')
    ask(null)
    refresh((v) => v + 1)
    scroller.current?.scrollTo(0, 0)
  }
  function add() {
    if (tool === 'Pricing') switchTo('Counts')
    clearSearch()
    edit((s) => addLine(s, tool))
    requestAnimationFrame(() => {
      const field = scroller.current?.querySelector<HTMLInputElement>(
        'tr:last-child input',
      )
      field?.focus()
      field?.scrollIntoView({ block: 'center' })
    })
  }
  function remove(i: number) {
    edit((s) => removeLine(s, tool, i))
    ask(null)
    refresh((v) => v + 1)
  }
  const amounts = indices.map((i) => {
    if (isParts) {
      const p = sheet.parts[i]!
      return p.price === null ? null : needed(sheet, p) * p.price
    }
    return extended(sheet.counts[i]!.qty, pricing?.rates[i] ?? newRate())
  })
  const total = amounts.reduce<number>((sum, n) => sum + (n ?? 0), 0)
  const priced = amounts.filter((n) => n !== null).length
  const headers = isParts
    ? ['Part', 'Qty per', 'Assigned fixture', 'Needed', 'Unit cost', 'Cost', '']
    : isPricing
      ? ['Fixture', 'Price', 'Count', 'Rate source', 'Basis', 'Extension']
      : ['Fixture', 'Count', 'Plan tag', 'Page', 'Group', 'Unit', '']
  const changed = !!drafts[version]
  const affected =
    typeof confirm === 'number'
      ? sheet.parts.filter((p) => p.countIndex === confirm).length
      : 0
  return (
    <dialog
      ref={dialog}
      onBlurCapture={() => {
        typingField.current = null
      }}
      className="worksheet"
      aria-label={target.name + ' bid workspace'}
      onCancel={(e) => {
        e.preventDefault()
        if (confirm !== null) ask(null)
        else close()
      }}
    >
      <header className="wsTop">
        <button className="backBoard" onClick={close}>
          <ArrowLeft />
          Board
        </button>
        <div className="wsTitle">
          <h2>{target.name}</h2>
          <span>
            {target.number} · {sheet.label}
          </span>
        </div>
        <div className="wsSave">
          <LockKeyhole />
          {changed ? 'Local edits' : 'Read-only source'}
        </div>
        <button aria-label="Close workspace" onClick={close}>
          <X />
        </button>
      </header>
      <div className="wsTabs">
        <div role="group" aria-label="Bid tools">
          {tools.map((t, i) => {
            const Icon = icons[i]!
            return (
              <button
                key={t}
                aria-pressed={t === tool}
                onClick={() => {
                  switchTo(t)
                  clearSearch()
                }}
              >
                <Icon />
                {t}
              </button>
            )
          })}
        </div>
        <label>
          Version
          <select
            aria-label="Bid version"
            value={version}
            onChange={(e) => {
              select(+e.target.value)
              pick(0)
              remember(null)
              clearSearch()
            }}
          >
            {target.sheets.map((v, i) => (
              <option key={i} value={i}>
                {v.label}
                {drafts[i] ? ' · Edited' : ''}
              </option>
            ))}
          </select>
        </label>
        {isPricing && sheet.books.length > 0 && (
          <label>
            Pricing
            <select
              aria-label="Pricing version"
              value={book}
              onChange={(e) => {
                pick(+e.target.value)
                clearSearch()
              }}
            >
              {sheet.books.map((b, i) => (
                <option key={i} value={i}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="wsOptions">
        <label className="wsSearch">
          <Search />
          <input
            autoComplete="off"
            type="search"
            aria-label="Search worksheet"
            value={query}
            placeholder={
              isParts ? 'Find a part or fixture' : 'Find a fixture, tag or page'
            }
            onChange={(e) => {
              search(e.target.value)
              scroller.current?.scrollTo(0, 0)
            }}
          />
        </label>
        <span>
          {indices.length} of {all.length} rows
        </span>
        {undo && (
          <button
            onClick={() => {
              change(version, undo.before)
              remember(null)
              ask(null)
              if (
                !undo.before?.books.length &&
                !target.sheets[version]?.books.length
              )
                pick(0)
              refresh((v) => v + 1)
            }}
          >
            <Undo2 />
            Undo
          </button>
        )}
        {changed && (
          <button onClick={() => ask('reset')}>
            <RotateCcw />
            Discard edits
          </button>
        )}
        <button className="primary" onClick={add}>
          <Plus />
          {isParts ? 'Add part' : 'Add fixture'}
        </button>
      </div>
      {confirm !== null && (
        <div className="wsConfirm" role="alert">
          <span>
            {confirm === 'reset'
              ? 'Restore this version across Counts, Takeoffs and Pricing?'
              : 'Remove this fixture, its prices and ' +
                affected +
                ' linked part lines from the local copy?'}
          </span>
          <button onClick={() => ask(null)}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              if (confirm === 'reset') {
                change(version, null)
                pick(0)
                remember(null)
                clearSearch()
              } else remove(confirm)
            }}
          >
            {confirm === 'reset' ? 'Restore version' : 'Remove fixture'}
          </button>
        </div>
      )}
      <div className="wsScroll" ref={scroller}>
        {indices.length === 0 ? (
          <div className="wsEmpty">
            <Layers3 />
            <h3>
              {query
                ? 'No matching rows'
                : 'No ' +
                  (isParts ? 'takeoff parts' : 'fixtures') +
                  ' in this version'}
            </h3>
            <p>
              {query
                ? 'Clear the search to see every row.'
                : isParts
                  ? 'Add a part or select another bid version.'
                  : 'Add a fixture here to use it in Counts and Pricing.'}
            </p>
            {query ? (
              <button onClick={clearSearch}>Clear search</button>
            ) : (
              <button onClick={add}>
                <Plus />
                {isParts ? 'Add part' : 'Add fixture'}
              </button>
            )}
          </div>
        ) : (
          <table className={'wsTable ' + tool} key={revision}>
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {indices.map((i, at) => {
                const c = sheet.counts[i],
                  p = sheet.parts[i],
                  r = pricing?.rates[i] ?? newRate()
                function textField(
                  key: 'name' | 'unit' | 'tag' | 'page' | 'group',
                  title: string,
                ) {
                  return (
                    <input
                      autoComplete="off"
                      value={c![key]}
                      aria-label={title + ' ' + (i + 1)}
                      placeholder={key === 'name' ? 'Fixture name' : '—'}
                      onChange={(e) =>
                        edit((s) => {
                          s.counts[i]![key] = e.target.value
                        })
                      }
                    />
                  )
                }
                return (
                  <tr key={i}>
                    {isParts && p ? (
                      <>
                        <td>
                          <input
                            autoComplete="off"
                            aria-label={'Part ' + (i + 1)}
                            placeholder="Part name"
                            value={p.name}
                            onChange={(e) =>
                              edit((s) => {
                                s.parts[i]!.name = e.target.value
                              })
                            }
                          />
                        </td>
                        <td>
                          <Amount
                            label={'Quantity per fixture ' + (i + 1)}
                            value={p.qty}
                            set={(n) =>
                              edit((s) => {
                                s.parts[i]!.qty = n!
                              })
                            }
                          />
                        </td>
                        <td>
                          <select
                            aria-label={'Assigned fixture ' + (i + 1)}
                            value={p.countIndex ?? ''}
                            onChange={(e) =>
                              edit((s) => {
                                s.parts[i]!.countIndex =
                                  e.target.value === '' ? null : +e.target.value
                              })
                            }
                          >
                            <option value="">Unassigned</option>
                            {sheet.counts.map((f, n) => (
                              <option key={n} value={n}>
                                {f.tag ? f.tag + ' · ' : ''}
                                {f.name} × {f.qty}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td>{Number(needed(sheet, p).toFixed(4))}</td>
                        <td>
                          <Amount
                            label={'Unit cost ' + (i + 1)}
                            value={p.price}
                            optional
                            set={(n) =>
                              edit((s) => {
                                s.parts[i]!.price = n
                              })
                            }
                          />
                        </td>
                        <td>{money(amounts[at]!)}</td>
                      </>
                    ) : isPricing && c ? (
                      <>
                        <td>
                          <b>{c.name || 'Unnamed fixture'}</b>
                          <small>
                            {[c.tag, c.page, c.group]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </td>
                        <td>
                          <Amount
                            label={'Price ' + (i + 1)}
                            value={r.price}
                            optional
                            set={(n) =>
                              edit((s) => updateRate(s, book, i, { price: n }))
                            }
                          />
                        </td>
                        <td>
                          <Amount
                            label={'Count ' + (i + 1)}
                            value={c.qty}
                            set={(n) =>
                              edit((s) => {
                                s.counts[i]!.qty = n!
                              })
                            }
                          />
                        </td>
                        <td>{r.source || 'Unassigned'}</td>
                        <td>
                          <select
                            aria-label={'Price basis ' + (i + 1)}
                            value={r.fixed ? 'fixed' : 'unit'}
                            onChange={(e) =>
                              edit((s) =>
                                updateRate(s, book, i, {
                                  fixed: e.target.value === 'fixed',
                                }),
                              )
                            }
                          >
                            <option value="unit">Per unit</option>
                            <option value="fixed">Fixed</option>
                          </select>
                        </td>

                        <td>{money(amounts[at]!)}</td>
                      </>
                    ) : c ? (
                      <>
                        <td>{textField('name', 'Fixture')}</td>
                        <td>
                          <Amount
                            label={'Count ' + (i + 1)}
                            value={c.qty}
                            set={(n) =>
                              edit((s) => {
                                s.counts[i]!.qty = n!
                              })
                            }
                          />
                        </td>
                        <td>{textField('tag', 'Plan tag')}</td>
                        <td>{textField('page', 'Page')}</td>
                        <td>{textField('group', 'Group')}</td>
                        <td>{textField('unit', 'Unit')}</td>
                      </>
                    ) : null}
                    {!isPricing && (
                      <td>
                        <button
                          className="wsRemove"
                          aria-label={
                            'Remove ' +
                            (isParts ? 'part ' : 'fixture ') +
                            (i + 1)
                          }
                          onClick={() => (isParts ? remove(i) : ask(i))}
                        >
                          <Trash2 />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <footer className="wsFooter">
        <span>
          <LockKeyhole />
          Edits stay in this tab until reload. Production is read-only.
        </span>
        {tool !== 'Counts' && (
          <strong>
            {priced} of {indices.length} priced ·{' '}
            {isParts ? 'Parts before rounding' : 'Visible lines'} {money(total)}
          </strong>
        )}
        <button className="primary" onClick={close}>
          Back to board <SquareArrowOutUpRight />
        </button>
      </footer>
    </dialog>
  )
}
