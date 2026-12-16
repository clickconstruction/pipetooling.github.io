/**
 * The Customers list's failed read, in words for the retry panel (finding 958). The page drew a failure as one red
 * line in place of the whole list, with nothing to press: *The app was busy renewing your sign-in, so this did not
 * load. Try again.* and no way to try. The read now keeps its `{ kind, message }` failure and the page draws it on
 * `OfflineRetryPanel`, which offers Retry for a lost signal and for a request whose sign-in lock was stolen.
 */
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../offlineRecoveryState'

/** The caller's sentence the failure leads with when the error brings no plain words of its own. */
export const CUSTOMERS_READ_FAILED_WORDS = 'Customers did not load.'

/** A failed read of the list, of its note counts or of the counts behind it, as the retry panel takes it. */
export function customersReadFailure(error: unknown): OfflineRecoveryLastError {
  return recoveryFailureFromError(error, CUSTOMERS_READ_FAILED_WORDS)
}
