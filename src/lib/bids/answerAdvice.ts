import { planFindings, type AstraLine } from './astraBid'
import { sum, type Row, type Side } from './fableReview'
import { decisionText, suggestedReplies } from './questionFocus'

export type Confidence = 'High' | 'Medium' | 'Low'
export type Suggestion = { label: string; text: string; qty?: number; pricing?: string }
export type Advice = {
  by: 'Astra' | 'Review guide' | 'Comparison' | 'Fable'
  confidence: Confidence
  why: string
  recommended: string
  options: Suggestion[]
}
const option = (label: string, text: string, pricing?: string): Suggestion => ({ label, text, pricing })
const guide = (confidence: Confidence, why: string, first: Suggestion, ...rest: Suggestion[]): Advice => ({
  by: 'Review guide',
  confidence,
  why,
  recommended: first.label,
  options: [first, ...rest],
})
const level = (word: string): Confidence =>
  word.toLowerCase() === 'high' ? 'High' : word.toLowerCase() === 'medium' ? 'Medium' : 'Low'

// Keep the original string for plan verification and the question RPC. Only the
// display copy can lose the trailer. An action always comes from a whole option.
export function workerAdvice(question: string): Advice | undefined {
  const replies = suggestedReplies(question)
  const header = /\nRecommend ([AB]) \((High|Medium|Low)\) - ([^\r\n]{8,240})\r?\nOption A - /i.exec(question)
  if (!header || replies.length !== 2 || !header[3]?.trim() || replies.some((x) => !x)) return
  const options = replies.map((text) => option(text, text))
  return {
    by: 'Astra',
    confidence: level(header[2]!),
    why: header[3].trim(),
    options,
    recommended: options[header[1]!.toUpperCase() === 'A' ? 0 : 1]!.label,
  }
}
export function questionBody(q: string) {
  return workerAdvice(q)
    ? q.replace(
        /\r?\nRecommend [AB] \((?:High|Medium|Low)\) - [^\r\n]{8,240}\r?\nOption A - [^\r\n]+\r?\nOption B - [^\r\n]+\s*$/i,
        '',
      )
    : q
}

// Older questions have no model preference. Label a review rule as a guide,
// never as a reply, approved design, or an opinion supplied by a worker.
export function questionAdvice(question: string): Advice {
  const explicit = workerAdvice(question)
  if (explicit) return explicit
  const replies = suggestedReplies(question)
  const hold = option(
    'Get confirmation first',
    'Keep this decision open. Request written clarification of the affected scope before final pricing.',
    'Keep the disputed work separate until confirmed.',
  )
  if (replies.length === 2)
    return guide(
      'Low',
      'Both alternatives are recorded. No preference was saved with this question. Verify which applies before committing.',
      hold,
      ...replies.map((r) => option(r, r)),
    )
  const q = question.replace(/\s+/g, ' ')
  if (
    /\bgrease\b/i.test(q) &&
    /stub[ -]?ups?/i.test(q) &&
    /\b(?:five|5)\s+(?:tenant )?bays\b/i.test(q) &&
    /\b(?:two|2)\s+(?:bays|branches)\b/i.test(q) &&
    /keynote/i.test(q) &&
    /\b(?:all|each)\b/i.test(q)
  )
    return guide(
      'Medium',
      'The keynote covers each bay. Only two grease branches are drawn. Carry five provisionally and verify the route before pricing.',
      {
        label: 'All five bays',
        qty: 5,
        text: 'Allow five grease stub-ups per keynote. Verify the extra three connections and main routing. Leave sanitary scope unchanged.',
        pricing: 'Price the extra three connections, main, fittings and trenching separately.',
      },
      {
        label: 'Two as drawn',
        qty: 2,
        text: 'Carry two grease stub-ups as drawn. Identify the other three as an alternate pending clarification. Leave sanitary scope unchanged.',
        pricing: 'Separate the three possible extras from the drawn work.',
      },
    )
  if (/compressor/i.test(q) && /installed/i.test(q) && /labor/i.test(q) && /quote|pricing/i.test(q))
    return guide(
      'High',
      'Keeping equipment separate makes field labor visible and avoids paying for installation twice. Confirm the package inclusions.',
      option(
        'Quote equipment separately',
        'Get a separate compressor and tank quote. Include field installation once and check accessories and drains.',
        'Material quote pending. Retain field labor once.',
      ),
      option(
        'Wait for an installed price',
        'Request an installed package with labor itemized. Remove overlapping field labor only after checking the quote.',
        'Verify labor coverage before using the installed rate.',
      ),
    )
  if (/waste[- ]oil/i.test(q) && /equipment connections/i.test(q) && /vendor/i.test(q))
    return guide(
      'Medium',
      'The connection requirement supports hookup labor. The purchasing responsibility still needs confirmation.',
      option(
        'Connect vendor equipment',
        'Include connections to vendor-furnished equipment provisionally. Verify who supplies equipment and connection materials.',
      ),
      option(
        'Stub-outs only',
        'Carry conduit and stub-outs only, subject to written confirmation of final connections by others.',
      ),
      option(
        'Quote complete system',
        'Request a separate full-system quote with installation itemized and check for overlap.',
      ),
    )
  if (
    /arrest[eo]rs/i.test(q) &&
    /shower/i.test(q) &&
    /each service/i.test(q) &&
    /two tagged/i.test(q) &&
    /add two/i.test(q)
  )
    return guide(
      'Medium',
      'A minimum by service adds shower coverage beyond the two tags. Check remaining groups and isolation valves.',
      {
        label: 'Allow two more at showers',
        qty: 4,
        text: 'Carry four arrestors provisionally including the two shower supplies. Verify lavatory groups and isolation valves before final pricing.',
      },
      {
        label: 'Two tagged',
        qty: 2,
        text: 'Keep the two tagged units as the starting count and identify untagged service groups as pending extras.',
      },
    )
  if (/fire protection/i.test(q) && /licensed/i.test(q) && /subcontract/i.test(q))
    return guide(
      'Medium',
      'A dedicated contractor is identified. Confirm the trade split with the GC before excluding the package.',
      option(
        'Separate trade',
        'Keep the fire package separate pending written scope confirmation. Retain plumbing work in the room.',
      ),
      option(
        'Include subcontract quote',
        'Carry a distinct fire protection subcontract quote in the base scope once inclusions are verified.',
      ),
    )
  if (
    /reused|existing/i.test(q) &&
    /flush valves?/i.test(q) &&
    /faucet/i.test(q) &&
    /device|whole.fixture/i.test(q)
  )
    return guide(
      'High',
      'The fixtures are being reused. Pricing the replacement devices separately avoids charging for whole fixtures.',
      option(
        'Quote replacement devices',
        'Get device-only material quotes, verify power requirements and include installation labor once. Exclude reused fixture bodies.',
      ),
      option(
        'Review substitute rates',
        'Check approved device-only rates. Verify labor coverage and remove any duplicate fixture cost.',
      ),
    )
  if (/addendum|missing (?:sheet|detail)|conflict|disagree|clarif|code\b|permit|fees?\b/i.test(q))
    return guide(
      'Low',
      'The question identifies an unresolved requirement. A written answer can settle the scope before you commit.',
      hold,
      option(
        'Carry a separate allowance',
        'Keep a provisional allowance separate from confirmed work. Document the open requirement and revisit it before submission.',
      ),
    )
  if (/quote|supplier|furnish|labor|installed|material|price|rate\b/i.test(q))
    return guide(
      'Medium',
      'The pricing basis is open. Separate supply from installation until the quote identifies its inclusions.',
      option(
        'Get itemized pricing',
        'Request itemized supply and installation pricing for this scope. Check inclusions before applying any rate.',
      ),
      hold,
    )
  const subject = decisionText(question).ask.trim()
  return guide(
    'Low',
    'No preferred answer was recorded. Check the cited plan or obtain a reply before accepting an assumption.',
    { ...hold, text: 'Keep this decision open for written clarification. ' + subject.slice(0, 550) },
    option(
      'Separate provisional scope',
      'Carry the documented work only as a working estimate. Identify unresolved scope separately for review.',
    ),
  )
}

export function planAdvice(line: AstraLine): Advice {
  const findings = planFindings(line)
  const conflict = findings.find((f) => f.key === 'discrepancy')
  const missing = findings.find((f) => f.key === 'missing')
  const issue = conflict ?? missing ?? findings[0]
  const label = line.name.slice(0, 130)
  const subject = label + ' · PDF ' + line.page
  const current = option(
    'Keep the working count',
    'Keep ' +
      line.count +
      ' for ' +
      subject +
      ' provisionally. Check package inclusions and any separate field work.',
  )
  const extra = option(
    'Separate potential extras',
    'Price the unresolved work separately for ' +
      subject +
      '. Reconcile it against existing scope before adding charges.',
  )
  const check = option(
    'Clarify before pricing',
    'Hold the disputed portion of ' +
      subject +
      ' for confirmation. ' +
      (issue?.text ?? 'Verify the latest plan and detail.').slice(0, 500),
  )
  if (conflict || issue?.priority === 'resolve')
    return guide('Low', 'The plan check is unresolved. ' + issue?.text.slice(0, 240), check, current, extra)
  if (missing) return guide('Low', 'A reference is incomplete. ' + missing.text.slice(0, 240), check, current)
  return guide(
    'Medium',
    'The count has a source. Check the cost note for items the package may already cover.',
    current,
    extra,
  )
}

export function fableSource(source: string) {
  const tag = /\r?\nAdvice \((High|Medium|Low)\) - ([^\r\n]{8,220})$/i.exec(source.trimEnd())
  return tag
    ? { source: source.slice(0, tag.index), why: tag[2]!.trim(), confidence: level(tag[1]!) }
    : { source }
}

// Each robot's evidence remains its own. Never send another takeoff or a
// human answer into a worker. Confidence here describes the comparison.
export function comparisonAdvice(row: Row): Advice {
  const quantity = (side: Side) => sum(row[side], 'qty')
  const name = row.item.slice(0, 140)
  const a = quantity('astra'),
    f = quantity('fable')
  const options: Suggestion[] = []
  const push = (label: string, qty: number | undefined) => {
    if (qty === undefined || options.some((x) => x.qty === qty)) return
    const amount = qty + ' ' + row.unit
    options.push({
      label: label + ' · ' + amount,
      qty,
      text:
        'Carry ' +
        amount +
        ' for ' +
        name +
        ' using ' +
        label +
        ' as the starting point. Verify the scope on the cited pages.',
    })
  }
  push(a === f ? 'Both estimates' : 'Astra', a)
  push('Fable', f)
  push('Your worksheet', row.mine)
  const all = [...row.astra, ...row.fable]
  const indirect = all.some((i) => i.match === 'proxy' || i.method === 'modeled' || i.method === 'allowance')
  const missing = a === undefined || f === undefined
  const different = a !== f || (row.mine != null && row.mine !== a)
  const verify = option(
    'Reconcile the drawings',
    'Verify ' +
      name +
      ' against the plan and schedule before choosing a quantity. Keep any disputed work separate.',
  )
  const low = missing || different || indirect
  const why = missing
    ? 'Only one takeoff contains this line. A missing entry does not establish a zero quantity.'
    : different
      ? 'Quantities differ. Compare the cited locations and check for shared assemblies or duplicated scope.'
      : indirect
        ? 'The counts agree but a model, allowance or substitute rate needs checking.'
        : 'Both independent takeoffs support the same quantity from measured or counted work. Review installation and pricing separately.'
  return {
    by: 'Comparison',
    confidence: low ? 'Low' : 'High',
    why,
    options: [...options, verify],
    recommended: low ? verify.label : options[0]!.label,
  }
}
