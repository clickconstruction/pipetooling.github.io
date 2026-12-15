const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const id = (i) =>
  String(i)
    .padStart(32, '0')
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
async function fixture() {
  const db = new PGlite()
  for (const path of [
    'supabase/tests/job_handoff/fixture.sql',
    'supabase/migrations/20261108100000_job_people_estimate_author.sql',
    'supabase/migrations/20261215201849_estimator_job_handoff.sql',
    'supabase/migrations/20261215201849_estimator_job_handoff.sql',
  ])
    await db.exec(fs.readFileSync(path, 'utf8'))
  const query = async (actor, sql, params = []) =>
    db.transaction(async (tx) => {
      if (!Number.isInteger(actor)) throw Error('Choose a fixture')
      await tx.exec("SET LOCAL test.actor='" + actor + "';SET LOCAL ROLE authenticated;")
      return (await tx.query(sql, params)).rows[0].data
    })
  const call = (actor, job, action = 'read', data = {}) =>
    query(actor, 'select job_handoff($1,$2,$3) as data', [
      id(job),
      action,
      JSON.stringify({ request: crypto.randomUUID(), ...data }),
    ])
  const list = (actor, q = '', history = false) => query(actor, 'select estimator_jobs($1,$2) as data', [q, history])
  return { db, query, call, list }
}
module.exports = { fixture, id }
