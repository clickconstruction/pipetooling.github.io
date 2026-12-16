const { chromium, webkit } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const html = path.resolve('ClickTooling Astra.html')
const safari = process.argv.includes('--webkit')
;(async () => {
  const browser = await (safari ? webkit : chromium).launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 960 } })
    await page.route(/^https?:/, (r) => r.abort())
    page.setDefaultTimeout(4000)
    const errors = new Set()
    page.on('pageerror', (e) => {
      console.log(e.stack.slice(0, 450))
      errors.add(e.message.slice(0, 200))
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.add(m.text().slice(0, 200))
    })
    page.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.add('Unexpected network request')
    })
    const $ = (s) => page.locator(s)
    const click = async (name) =>
      page
        .getByRole('button', { name, exact: typeof name === 'string' })
        .first()
        .click()
    const show = async (t) => page.getByText(t, { exact: false }).first().waitFor()
    const text = async (s, t) => assert.ok((await $(s).innerText()).includes(t), 'Missing ' + t + ' in ' + s)
    const screen = async (name) => {
      if (!safari) {
        await page.waitForTimeout(175)
        await page.screenshot({ path: name + '.png' })
      }
    }
    const close = () => click('Close')
    const tools = async (action) => {
      await click('Offline spike')
      await click(action)
    }
    const open = async (id) => $('[data-row="' + id + '"]').click()
    const viaBoard = async (id) =>
      $('#bid-board-row-' + id + ' [data-robot-line] button')
        .first()
        .click()
    const resize = async (width) => {
      await page.setViewportSize({ width, height: width <= 768 ? 844 : 960 })
      await page.waitForTimeout(200)
    }
    const fits = async () => {
      const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
      assert.ok(sizes[0] <= sizes[1], JSON.stringify(sizes))
    }
    const check = async () => {
      assert.deepEqual([...errors], [])
      await fits()
    }
    const role = async (id) => {
      await click('Offline spike')
      await $('select[aria-label="View as"]').selectOption(id)
    }
    const board = async () => {
      await click(/queued · Robot Board/)
      await $('.as.board').waitFor()
    }
    async function load(dark = false) {
      if (safari) {
        await page.goto('about:blank')
        await page.setContent(fs.readFileSync(html, 'utf8').replace("location.hash==='#dark'", String(dark)))
      } else await page.goto(pathToFileURL(html).href + (dark ? '#dark' : ''))
      await $('[data-robot-line]').first().waitFor()
    }
    await load()
    for (const width of [1400, 390]) {
      await resize(width)
      await check()
      const suffix = width === 390 ? ' phone' : ''
      await screen('Bid Board' + suffix)
      await viaBoard('1031')
      await show('Who supplies the break room sink')
      await screen('Question' + suffix)
      await $('dialog input[type=radio]').first().check()
      await click('Save answer')
      await text('dialog', 'Queue position 1 of 4')
      await text('dialog', 'finish Northline Offices first')
      await screen('Answer saved' + suffix)
      await close()
      await board()
      await check()
      await screen('Robot Board' + suffix)
      await text('.activebid', 'Northline Offices')
      await click(/4 Queued/)
      assert.deepEqual(await $('.entry b').allTextContents(), [
        'Parkside Dental',
        'Elm Street Clinic',
        'Lakeview Commons',
        'Juniper Coffee',
      ])
      await tools('Finish current step')
      await text('.activebid', 'No active bid')
      await tools('Simulate pickup')
      await text('.activebid', 'Parkside Dental')
      await tools('Reset spike')
      await click(/Needs you · 2/)
      await show('Parkside Dental')
      await screen('Needs you' + suffix)
      await click('Answer')
      await text('dialog', 'Parkside Dental')
      await close()
      await tools('Bid Board')
      await board()
      await open('1018')
      await $('dialog select').first().selectOption('Right')
      await $('dialog select').last().selectOption('Correct count')
      assert.ok(await page.getByRole('button', { name: 'Finish check' }).isDisabled())
      await $('dialog input[type=number]').fill('3')
      await click('Finish check')
      await text('dialog', 'Queue position 4 of 4')
      await close()
      await role('view')
      await board()
      await open('1031')
      await text('dialog', 'Only Mara Chen')
      assert.equal(await $('dialog input').count(), 0)
      await close()
      await tools('Open Console as operator')
      await show('Stop the rounds')
      await screen('Console' + suffix)
      await open('1016')
      await $('dialog input[type=checkbox]').check()
      await click('Requeue request')
      await text('dialog', 'Queue position 5 of 5')
      await close()
      await click('Stop the rounds')
      await click('Confirm stop')
      await text('.activebid', 'Stopped')
      await click('Start again')
      await tools('Reset spike')
      await board()
      await tools('Miss checker signals')
      await text('.as.board', 'Checker overdue')
      await text('.activebid', 'Northline Offices')
      await tools('Finish current step')
      await click('Offline spike')
      assert.ok(await page.getByRole('button', { name: 'Simulate pickup' }).isDisabled())
      await close()
      await tools('Reset spike')
      await board()
      await tools('Lose worker signal')
      await text('.activebid', 'No worker signal')
      await tools('Expire worker claim')
      await text('[data-row="1024"]', 'On hold')
      await tools('Reset spike')
      await board()
      await tools('Replace Northline plans')
      await open('1024')
      await text('dialog', 'previous run is frozen')
      await click('Confirm set and request counts')
      await close()
      await open('1014')
      await text('dialog', 'Comparison stays locked')
      assert.equal(await $('dialog input').count(), 0)
      await close()
      await open('1040')
      await click('Request counts')
      await text('dialog', 'Queue position')
      await click('Leave this one to me')
      await click('Confirm withdrawal')
      await text('dialog', 'Opted out')
      await close()
      await role('ben')
      await board()
      await open('1021')
      await $('dialog input[type=checkbox]').check()
      await click('Approve internal draft')
      await text('dialog', 'Nothing was sent')
      await close()
      await tools('Reset spike')
      await $('[data-robot-line]').first().waitFor()
      await check()
      console.log(width, 'workflows passed')
    }
    for (const width of [320, 375, 430, 768, 1024, 1280]) {
      await resize(width)
      await fits()
      await board()
      await fits()
      await open('1031')
      await fits()
      await close()
      await click('Bid Board')
      await $('[data-robot-line]').first().waitFor()
    }
    await page.goto('about:blank')
    await load(true)
    await resize(1400)
    await board()
    await screen('Dark')
    await check()
    console.log('Offline suite passed.')
  } catch (e) {
    const page = browser.contexts()[0].pages()[0]
    console.error((await page.locator('body').innerText()).slice(0, 650))
    await page.screenshot({ path: 'Inspect.png' })
    throw e
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
