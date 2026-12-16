/**
 * Miles on a contractor's pay stub (punch list #500): the week's report, as rules.
 *
 * The rules live on the edge, in `supabase/functions/_shared/mileReports.ts`, because the sub portal's function
 * reads them when a contractor answers. The app reads the same file through here, so the two cannot disagree.
 */
export * from '../../../supabase/functions/_shared/mileReports'
