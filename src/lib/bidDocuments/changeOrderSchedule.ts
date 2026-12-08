/**
 * The two facts of a change order's effect on time: the days and the completion date after it. The rules live in
 * `supabase/functions/_shared/changeOrderSchedule.ts`, beside the change-order bridge that reads them, where the dev seat's
 * `plan_change_order` reads them too.
 */
export * from '../../../supabase/functions/_shared/changeOrderSchedule'
