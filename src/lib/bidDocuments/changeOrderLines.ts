/**
 * The cost lines of the Bids change-order form: what was typed, read as priced lines, a net and the lines a draft stores. The rules live in
 * `supabase/functions/_shared/changeOrderLines.ts`, beside the change-order bridge that reads them, where the dev seat's
 * `plan_change_order` reads them too.
 */
export * from '../../../supabase/functions/_shared/changeOrderLines'
