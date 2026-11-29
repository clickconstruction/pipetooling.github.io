import type { EsignConsentPayload } from '../esignConsent'

/**
 * What a signer submits from `EstimateAcceptBody`: a typed name or a drawn signature, with the consent they saw.
 * Its home is here, under `src/lib`, so the kernels that sign a lien release with the same body can name it
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/estimates/EstimateAcceptBody.tsx` exports it again.
 */

/** v2.3100: the ESIGN / Texas UETA consent text the signer saw, sent up with the signature and stored on `esign_consents`. */
type WithConsent = { consent?: EsignConsentPayload }

export type EstimateAcceptSubmitPayload =
  | ({ mode: 'type'; printedName: string } & WithConsent)
  | ({ mode: 'draw'; printedName: string; signaturePngBase64: string } & WithConsent)
