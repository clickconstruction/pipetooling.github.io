import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SendWindowSigner } from '../contracts/ContractSendWindow'
import { PaperAskList } from '../contracts/PaperAskList'
import { askCovers, askLines, askValues, formHasAsk } from '../../lib/forms/formAsk'
import { readFormSchema, readPartyRecordFacts, writeSeedValues, type PartyRecordFacts } from '../../lib/forms/formSeedIo'
import type { FormSchema } from '../../lib/forms/formSchema'
import type { PartyFacts } from '../../lib/forms/formDetails'
import { partySigningFor, type SendWindowParty } from '../../lib/documents/paperPartyPick'

/**
 * What a form asks an outside party, for the send window (punch list #452). While a party's first send of a form is
 * open, this reads the form's boxes and what the party's record says of it, and hands the window two things: the list
 * **What they will be asked**, and the step that writes what is filled in ahead onto the paper's row before the email
 * goes. A paper of words, a copy sent again and a form with nothing to fill hand back nothing, and the window is as it was.
 */
export type PaperAsk = {
  askSlot?: (signer: SendWindowSigner) => ReactNode
  seedRow?: (docId: string, signer: SendWindowSigner) => Promise<void>
}

const NOTHING_KNOWN: PartyRecordFacts = { partyName: null, partyAddress: null, partyPhone: null, partyEmail: null }

export function usePaperAsk(input: {
  /** The Book entry's form, or null for a paper of words or a window that is not a first send to a party. */
  formTemplateId: string | null
  /** The company on file the paper is with. Null for someone on no list. */
  business: { table: 'customers' | 'supply_houses' | 'gc_companies'; id: string } | null
  party: SendWindowParty | null
}): PaperAsk {
  const { formTemplateId, party } = input
  const businessTable = input.business?.table ?? null
  const businessId = input.business?.id ?? null
  const [schema, setSchema] = useState<FormSchema | null>(null)
  const [record, setRecord] = useState<PartyRecordFacts>(NOTHING_KNOWN)
  /** What the office typed on a line, by box. An emptied line is kept as '', so what we know does not come back. */
  const [typed, setTyped] = useState<Record<string, string>>({})

  useEffect(() => {
    setSchema(null)
    setTyped({})
    if (!formTemplateId) return
    let cancelled = false
    // A form that does not read leaves the window as it was: the paper still goes, with nothing filled in ahead.
    readFormSchema(formTemplateId).then(
      (s) => !cancelled && setSchema(s && formHasAsk(s) ? s : null),
      () => !cancelled && setSchema(null),
    )
    return () => {
      cancelled = true
    }
  }, [formTemplateId])

  useEffect(() => {
    setRecord(NOTHING_KNOWN)
    if (!formTemplateId || !businessTable || !businessId) return
    let cancelled = false
    readPartyRecordFacts({ table: businessTable, id: businessId }).then(
      (r) => !cancelled && setRecord(r),
      () => !cancelled && setRecord(NOTHING_KNOWN),
    )
    return () => {
      cancelled = true
    }
  }, [formTemplateId, businessTable, businessId])

  const factsFor = useCallback(
    (signer: SendWindowSigner): PartyFacts => ({
      ...record,
      partyName: record.partyName ?? (party?.name || null),
      signerName: signer.name,
      signerTitle: signer.title,
      signerEmail: signer.email,
      signingFor: party ? partySigningFor(party, signer.company, signer.name) : null,
    }),
    [record, party],
  )

  return useMemo<PaperAsk>(() => {
    if (!schema) return {}
    return {
      askSlot: (signer) => <PaperAskList lines={askLines(schema, askValues(schema, factsFor(signer), typed))} onType={(key, value) => setTyped((t) => ({ ...t, [key]: value }))} />,
      seedRow: async (docId, signer) => {
        await writeSeedValues(docId, askValues(schema, factsFor(signer), typed), askCovers(schema))
      },
    }
  }, [schema, factsFor, typed])
}
