/**
 * Permits, Builders: the reads and the write behind two names a person says are one company (punch list
 * #465, step 6). Every answer once for the list, and one or more rows appended on a press. The kernel is
 * `builderNames.ts`; no logic here.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { fetchAllRows } from '../supabasePaging'
import type { BuilderNameAnswer, BuilderNameAnswerRow } from './builderNames'

const NAME_ANSWER_COLUMNS = 'id, builder_key, other_key, answer, name, other_name, answered_by, answered_at'

function missingTable(error: unknown): boolean {
  const e = error as { message?: string; code?: string } | null
  return e != null && (e.code === '42P01' || e.code === 'PGRST205' || /could not find the table|relation .* does not exist/i.test(e.message ?? ''))
}

/**
 * Every answer on a pair of names, oldest first, a page at a time, the answer's own id settling two saved in
 * one instant: the newest row of a pair is the one that stands, and it is read last. Null before the table is
 * on the database, which the list reads as no answer.
 */
export async function loadBuilderNameAnswers(): Promise<BuilderNameAnswerRow[] | null> {
  try {
    return await fetchAllRows<BuilderNameAnswerRow>(
      (from, to) =>
        supabase
          .from('builder_name_answers' as never)
          .select(NAME_ANSWER_COLUMNS)
          .order('answered_at', { ascending: true })
          .order('id')
          .range(from, to) as unknown as PromiseLike<SupabaseClientResult<BuilderNameAnswerRow[]>>,
      'read the names folded together',
    )
  } catch (e) {
    if (missingTable(e)) return null
    throw e
  }
}

/** One answer to append: the page's name, the other name, and what was said. */
export type BuilderNameAnswerInput = { builderKey: string; otherKey: string; answer: BuilderNameAnswer; name: string; otherName: string }

/**
 * The answers of one press, appended in one request, so a take-back that undoes two ties lands whole or not
 * at all. Each is written in the name of the person signed in.
 */
export async function recordBuilderNameAnswers(inputs: readonly BuilderNameAnswerInput[]): Promise<void> {
  if (inputs.length === 0) return
  const { data: session } = await supabase.auth.getSession()
  const me = session.session?.user.id
  if (!me) throw new Error('Sign in again to answer.')
  await withSupabaseRetry(
    async () =>
      await supabase.from('builder_name_answers' as never).insert(
        inputs.map((i) => ({ builder_key: i.builderKey, other_key: i.otherKey, answer: i.answer, name: i.name, other_name: i.otherName, answered_by: me })) as never,
      ),
    'save the answer on the name',
  )
}
