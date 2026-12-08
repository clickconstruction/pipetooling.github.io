/**
 * What a change order does to the contract price, and the number it takes on its bid. The rules live in
 * `supabase/functions/_shared/changeOrderContract.ts`, beside the change-order bridge that reads them, where the dev seat's
 * `plan_change_order` reads them too.
 */
export * from '../../../supabase/functions/_shared/changeOrderContract'
