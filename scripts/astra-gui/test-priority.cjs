// PGlite 0.3.7 fallback for hosts without available PostgreSQL shared memory.
const path = require('node:path'),
  fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const root = path.resolve(process.argv[2] || path.join(__dirname, '../..'))
;(async () => {
  const db = new PGlite()
  try {
    for (const file of [
      'scripts/astra/fixture.sql',
      'supabase/migrations/20261214040835_astra_request_rounds.sql',
      'supabase/migrations/20261214051910_astra_fleet.sql',
      path.resolve(__dirname, 'priority.sql'),
      'scripts/astra/scenario.sql',
    ]) {
      await db.exec(fs.readFileSync(path.resolve(root, file), 'utf8'))
      console.log('Passed', path.basename(file))
    }
  } finally {
    await db.close()
  }
})().catch((e) => {
  console.error(e.message, e.where)
  process.exitCode = 1
})
