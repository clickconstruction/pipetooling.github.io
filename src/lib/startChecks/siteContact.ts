/**
 * Who we ask on a site, the one rule (punch list #382, finding 476 of the walk of 2026-11-20). Two screens name that
 * person: the Development page's Schedule look, and the Dashboard's Needs you line *owes us N answers*. Each had a
 * rule of its own. The look read the site's customer. The line read each job's own GC and customer. So a site whose
 * GC is named on the development and on no job read *The customer owes us…* on the line, under a look that named
 * the GC. Both now read this:
 *
 *   1. the GC's contact on the site's bids, by first name;
 *   2. the GC named on the development;
 *   3. the customer the site's bids and jobs name, where a screen holds it;
 *   4. the job's own GC, then the job's own customer;
 *   5. *the customer*, in those words.
 *
 * A job on no site has no 2 and no 3, so it reads as it did. Pure. No edge function copies this file: the words for
 * one name are `contactName` in `startCheckRows.ts`, which has a copy and is not changed.
 */
import { contactName } from './startCheckRows'

export type SiteContactFacts = {
  /** The GC's contact on the site's bids: the newest bid that names one. */
  gcContact?: string | null
  /** The GC named on the development itself. */
  siteGc?: string | null
  /** The customer the site's bids and jobs name. */
  siteCustomer?: string | null
  /** The job's own GC, and its own customer. */
  jobGc?: string | null
  jobCustomer?: string | null
}

export function siteContactName(facts: SiteContactFacts): string {
  const company = [facts.siteGc, facts.siteCustomer, facts.jobGc, facts.jobCustomer].map((name) => (name ?? '').trim()).find(Boolean) ?? ''
  return contactName({ gcContact: facts.gcContact, gc: company })
}
