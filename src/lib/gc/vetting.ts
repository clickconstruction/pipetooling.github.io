/**
 * GC mode, the real build, the Board's B2: vetting a company new to us and the award gate (question 3), moved word for word
 * from the GC mode prototype (branch spike/gc-mode, `gcVetting.ts`).
 */
import { leveledTotal } from './bids'
import { partnerById } from './lookups'
import type { GcState, Invite, Partner, PartnerVetting, PartnerVettingForm, TradePackage } from './types'
import { money } from './words'

const KNOWN: PartnerVetting = { status: 'approved' }

export function vettingOf(partner: Partner): PartnerVetting {
  return partner.vetting ?? KNOWN
}

/**
 * The two parts of an application the form holds (punch list #499, pick 499-M): its license and its two references.
 * The third part, the insurance certificate, is a paper of the company's and is read beside these.
 */
export function applicationFormParts(form: PartnerVettingForm | undefined): { license: boolean; references: boolean } {
  if (!form) return { license: false, references: false }
  return form.parts ?? { license: form.license.trim() !== '', references: form.references.trim() !== '' }
}

/** The three parts of an application (punch list #499): which are in, how many, and whether that is all of them. */
export interface ApplicationParts {
  license: boolean
  certificate: boolean
  references: boolean
  /** How many of the three are in. */
  count: number
  whole: boolean
}

/**
 * A company's application as the office and the portal both read it (punch list #499, picks 499-M and 499-R): the
 * license and the two references from its form, and the insurance certificate from its papers. A certificate is in
 * once the company sent one, waiting for the office's look or on file. The server's award refusal reads the same
 * three (`gc_award`).
 */
export function applicationParts(partner: Partner): ApplicationParts {
  const form = applicationFormParts(vettingOf(partner).form)
  const certificate = partner.coiReceived !== undefined || partner.coiExpires !== null
  const count = [form.license, certificate, form.references].filter(Boolean).length
  return { license: form.license, certificate, references: form.references, count, whole: count === 3 }
}

/**
 * Whole, then seen (punch list #499, pick 499-R): a company that applied from the site is the office's to see once
 * its application is whole. True while it still waits: it applied from the site, we have not decided on it, and a
 * part is missing. A company the office added never waits, whatever is in.
 */
export function waitsOnApplication(partner: Partner): boolean {
  return partner.appliedFromSiteOn !== undefined && partner.vetting?.status === 'new' && !applicationParts(partner).whole
}

/**
 * Where a new company's form stands, for the office's words: `in` once all three parts are in, `part` with fewer,
 * `none` with nothing. *Form in* means the whole application since punch list #499's PR 3.
 */
export function formStanding(partner: Partner): { state: 'in' | 'part' | 'none'; count: number } {
  const { count, whole } = applicationParts(partner)
  return { state: whole ? 'in' : count > 0 ? 'part' : 'none', count }
}

/** Can we award this company work worth `amount`? `why` says what stops it, in a sentence. */
export function canAward(partner: Partner, amount: number): { ok: boolean; why: string | null } {
  const v = vettingOf(partner)
  if (v.status === 'new') {
    const form = formStanding(partner)
    return {
      ok: false,
      why:
        form.state === 'in'
          ? `${partner.company} is not vetted yet. Their form came in. Approve them on Trade partners first.`
          : form.state === 'part'
            ? `${partner.company} is not vetted yet. Their form is ${form.count} of 3 in.`
            : `${partner.company} is not vetted yet. They have not sent their form.`,
    }
  }
  if (v.status === 'declined') return { ok: false, why: `We declined ${partner.company}${v.note ? `: ${v.note}` : ''}.` }
  if (v.limit !== undefined && amount > v.limit) {
    return { ok: false, why: `${partner.company} is approved up to ${money(v.limit)}. This award is ${money(amount)}.` }
  }
  return { ok: true, why: null }
}

/** A chip's words: "not vetted yet", "not vetted yet · 2 of 3 in", "approved up to $250,000", "declined". Empty for a plain approval. */
export function vettingWords(partner: Partner): string {
  const v = vettingOf(partner)
  if (v.status === 'new') {
    const form = formStanding(partner)
    return form.state === 'in' ? 'not vetted yet · form in' : form.state === 'part' ? `not vetted yet · ${form.count} of 3 in` : 'not vetted yet'
  }
  if (v.status === 'declined') return 'declined'
  return v.limit !== undefined ? `approved up to ${money(v.limit)}` : ''
}

/**
 * Companies waiting on the office's decision: a whole application first, then the ones whose form came in, oldest
 * form first. One that applied from the site and is not whole yet is not the office's to see (`waitsOnApplication`).
 */
export function partnersToVet(state: GcState): Partner[] {
  return state.partners
    .filter((p) => vettingOf(p).status === 'new' && !waitsOnApplication(p))
    .sort((a, b) => {
      const wa = applicationParts(a).whole
      const wb = applicationParts(b).whole
      if (wa !== wb) return wa ? -1 : 1
      const fa = a.vetting?.form?.sentOn
      const fb = b.vetting?.form?.sentOn
      if (fa && fb) return fa.localeCompare(fb)
      if (fa) return -1
      if (fb) return 1
      return a.company.localeCompare(b.company)
    })
}

/** The award gate for one quote, at the price its statement of work would carry (the reducer's own test). */
export function awardGate(state: GcState, pkg: TradePackage, invite: Invite): { ok: boolean; why: string | null } {
  const partner = partnerById(state, invite.partnerId)
  if (!partner) return { ok: true, why: null }
  return canAward(partner, leveledTotal(pkg, invite) ?? pkg.budget)
}

/** Everyone on our team, for "who is deciding": the job teams' names, each once. */
export function ourTeam(state: GcState): string[] {
  return [...new Set(state.projects.flatMap((p) => p.team ?? []).map((c) => c.name))]
}
