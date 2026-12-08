/**
 * A change order's standard terms, its heading and its signature blocks. The rules live in
 * `supabase/functions/_shared/changeOrderTerms.ts`, beside the change-order bridge that reads them, where the dev seat's
 * `plan_change_order` reads them too.
 */
export * from '../../../supabase/functions/_shared/changeOrderTerms'
