// Run from the repository root with PGlite on NODE_PATH. No Supabase connection.
const { chromium, webkit } = require('playwright')
const { PGlite } = require('@electric-sql/pglite')
const fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const input = path.resolve(process.argv[2])
const out = path.dirname(input)
const pdf = fs.readFileSync(process.argv[3]).toString('base64')
const db = new PGlite()
const safari = process.argv.includes('--webkit')
const first = '1024'
const bidIds = [first, '1031', '1018']
const toKey = (id) => 10 + bidIds.indexOf(id)
async function one(sql, args = []) {
  return (await db.query(sql, args)).rows[0].value
}
const round = (command) => one('select astra_round(key(5),$1::jsonb) as value', [JSON.stringify(command)])
const fleet = () => one('select astra_fleet() as value')
async function rpc(name, params) {
  let data
  if (name === 'astra_fleet') {
    data = await fleet()
    data.rows = data.rows.map((row) => ({ ...row, id: bidIds[Number(row.id.slice(-2)) - 10] }))
  } else {
    assert.equal(name, 'astra_bid')
    assert.ok(bidIds.includes(params.p_bid))
    data = await one('select astra_bid(key($1),$2,$3,$4) as value', [
      toKey(params.p_bid),
      params.p_action,
      params.p_event,
      params.p_answer,
    ])
  }
  return { data, error: null }
}
async function tick(expected) {
  const proc = spawn('python3', ['-B', path.join(__dirname, 'fixture_checker.py')], {
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  let result
  try {
    for await (const line of require('node:readline').createInterface({ input: proc.stdout })) {
      const cmd = JSON.parse(line)
      if (cmd.outcome) {
        result = cmd.outcome
        continue
      }
      const response = await round(cmd)
      if (cmd.op === 'inputs') response.pdf = pdf
      if (cmd.op === 'pulse') assert.equal((await fleet()).rows[0].step, cmd.step)
      proc.stdin.write(JSON.stringify(response) + '\n')
    }
    assert.equal(result, expected)
  } finally {
    proc.stdin.end()
  }
}
;(async () => {
  for (const file of [
    'scripts/astra/fixture.sql',
    'supabase/migrations/20261214040835_astra_request_rounds.sql',
    'supabase/migrations/20261214051910_astra_fleet.sql',
  ])
    await db.exec(fs.readFileSync(file, 'utf8'))
  await db.exec(
    "SELECT set_config('test.uid',key(1)::text,false); DELETE FROM bids WHERE id>key(12); INSERT INTO twin_credentials(id,twin_user_id,astra_only,token_hash) VALUES(key(5),key(3),true,'astra:'||repeat('a',64))",
  )
  await tick('idle')
  const browser = await (safari ? webkit : chromium).launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 940 } })
  try {
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route(/^https?:/, (r) => r.abort())
    await page.exposeFunction('fixtureRpc', rpc)
    await page.goto(pathToFileURL(input).href + '#integration')
    const click = (text) => page.getByText(text, { exact: true }).first().click()
    const check = (text) => page.getByText(text, { exact: false }).first().waitFor()
    const shot = async (name) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflow')
      if (!safari) await page.screenshot({ path: path.join(out, name + '.png') })
    }
    await check('Astra · Ask for a count')
    await shot('Bid board')
    await click('Astra · Ask for a count')
    await click('Ask Astra to count')
    await check('Queue 1 of 1')
    assert.equal((await fleet()).queued, 1)
    await tick('saved')
    await click('Refresh')
    await check('Include Alternate A?')
    await shot('Question')
    await rpc('astra_bid', { p_bid: '1031', p_action: 'request' })
    const running = await round({ op: 'claim' })
    await rpc('astra_bid', { p_bid: '1018', p_action: 'request' })
    await page.getByRole('textbox', { name: 'Include Alternate A?' }).fill('Base only')
    await click('Answer and resume')
    await check('Queue 1 of 2')
    await page.getByRole('button', { name: 'Close', exact: true }).last().click()
    await page.locator('a[href*="robot-board"]').filter({ hasText: 'Astra' }).first().click()
    await check('1 of 1 worker busy')
    await check('Next after the current bid')
    await shot('Robot board')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('region', { name: 'Astra workload' }).scrollIntoViewIfNeeded()
    await shot('Phone')
    await tick('busy')
    assert.equal((await round({ ...running, op: 'fail', reason: 'plans' })).state, 'saved')
    await tick('saved')
    const f = await fleet()
    assert.equal(f.queued, 1)
    assert.equal(f.review, 1)
    assert.equal(f.recovery, 1)
    await click('Refresh')
    await page.getByRole('button', { name: /Review draft/ }).click()
    await check('PDF page 1 · P1 rooms 101 and 102')
    await check('Needs a rate')
    assert.equal(await page.getByTestId('robot-status-way').count(),0)
    assert.equal(await page.getByText('Front of the line next batch').count(),0)
    await shot('Review')
    await click('Approve internal draft')
    await check('You approved this internal draft.')
    assert.equal((await fleet()).review, 0)
    assert.deepEqual(errors, [])
    console.log(
      'Passed GUI → database → Python checker → decision → priority → resume → review · ' +
        (safari ? 'WebKit' : 'Chromium'),
    )
  } catch (e) {
    console.error(
      await page
        .locator('body')
        .innerText()
        .then((t) => t.slice(0, 1400)),
    )
    throw e
  } finally {
    await browser.close()
  }
})()
  .catch((e) => {
    console.error(e.message.slice(0, 650))
    process.exitCode = 1
  })
  .finally(() => db.close())
