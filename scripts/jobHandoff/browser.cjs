// Local browser + real React page, Job Mode section, notes reader, Supabase client and migrated PostgreSQL.
// Browser contexts get separate fixture identities. No live URLs, sign-in, delivery, storage or Vault.
const { fixture, id } = require('./db.cjs')
const { chromium } = require('playwright')
const { build } = require('esbuild')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const origin = 'https://handoff.invalid'
async function bundle() {
  const mock = {
    useAuth: 'export const useAuth=()=>window.viewer',
    ToastContext: 'const showToast=()=>{};export const useToastContext=()=>({showToast})',
    ConfirmDialogContext: 'export const useConfirmDialog=()=>()=>false,usePromptDialog=()=>()=>null',
    JobDetailModalContext: 'export const useJobDetailModal=()=>null',
    useJobMessages: 'export const useJobMessages=()=>[]',
    fetchStreetViewPreview:
      'export const fetchStreetViewMeta=async()=>null,fetchStreetViewImageBlob=()=>null,googleStreetViewPanoUrl=()=>""',
    JobModeArrivalCheck: 'export const JobModeArrivalCheck=()=>null',
    JobStageChecklistStrip: 'export const JobStageChecklistStrip=()=>null',
    JobModePhotosLine: 'export const JobModePhotosLine=()=>null',
    JobFirstLookStrip: 'export const JobFirstLookStrip=()=>null',
    JobPaintedMapsStrip: 'export const JobPaintedMapsStrip=()=>null',
    TicketPress: 'export const TicketPress=()=>null',
    JobModeMachinesLine: 'export const JobModeMachinesLine=()=>null',
    CallButton: 'export const CallButton=()=>null',
    PhoneAttention: 'export const FieldCallback=()=>null',
    JobDocumentsStartChecks: 'export default ()=>null',
  }
  const source = `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {BrowserRouter} from 'react-router-dom'
 import EstimatorJobs from './src/pages/EstimatorJobs'
 import Crew from './src/components/jobMode/JobModeDetailsSection'
 import {JobHandoff} from './src/components/jobHandoff/Handoff'
 import {supabase} from './src/lib/supabase'
 // Drive the real thread listener with an INSERT signal, never a note body.
 const channels=new Set()
 supabase.channel=()=>{
   const listeners=[]
   const channel={
     listeners,
     on(kind,filter,callback){if(kind==='postgres_changes'&&filter.table==='jobs_ledger_thread_notes') listeners.push(callback);return channel},
     subscribe(){channels.add(channel);return channel},
     unsubscribe(){channels.delete(channel)}
   }
   return channel
 }
 supabase.removeChannel=c=>c.unsubscribe()
 window.signalNote=job_id=>{for(const c of channels) for(const fn of c.listeners) fn({new:{job_id}})}
 const job='${id(20)}'
 createRoot(document.getElementById('app')).render(<BrowserRouter>
 {window.viewer.role==='estimator'?<EstimatorJobs/>:window.viewer.role==='assistant'?<JobHandoff job={job} label="Willow Bend · Suite 200"/>:<Crew jobId={job} jobName="Willow Bend Dental" jobAddress="Willow Bend, Suite 200" hcpNumber="1042"/>}
 </BrowserRouter>)`
  const b = await build({
    stdin: { contents: source, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true,
    jsx: 'automatic',
    write: false,
    outdir: 'out',
    logLevel: 'silent',
    define: {
      'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: 'fixture' }),
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [
      {
        name: 'fixtures',
        setup(plugin) {
          plugin.onResolve({ filter: /./ }, (a) => {
            const k = a.path.split('/').pop()
            if (Object.hasOwn(mock, k)) return { path: k, namespace: 'stub' }
          })
          plugin.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: mock[a.path] }))
        },
      },
    ],
  })
  return {
    js: b.outputFiles.find((f) => f.path.endsWith('.js')).text,
    css:
      fs.readFileSync('src/index.css', 'utf8') +
      b.outputFiles
        .filter((f) => f.path.endsWith('.css'))
        .map((f) => f.text)
        .join(''),
  }
}
;(async () => {
  const { js, css } = await bundle()
  const { db, query } = await fixture()
  const helpers = fs
    .readFileSync('supabase/migrations/20261118010000_job_papers_lock.sql', 'utf8')
    .match(/CREATE OR REPLACE FUNCTION public.helper_on_job[\s\S]+?\$\$;/)[0]
  await db.exec(
    helpers +
      `
  GRANT SELECT ON jobs_ledger_thread_notes,users TO authenticated;
  ALTER TABLE jobs_ledger_thread_notes ENABLE ROW LEVEL SECURITY;
  CREATE POLICY fixture_crew ON jobs_ledger_thread_notes FOR SELECT TO authenticated USING(helper_on_job(job_id));
 `,
  )
  const browser = await chromium.launch()
  const errors = [],
    output = process.env.ARTIFACTS
  try {
    async function open(actor, role, width) {
      const page = await browser.newPage({ viewport: { width, height: 920 } })
      page.setDefaultTimeout(8000)
      await page.clock.install()
      page.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e.message.slice(0, 220))
      })
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url())
        if (url.origin !== origin) return route.abort()
        const viewer = { role, user: { id: id(actor) }, profileName: role === 'estimator' ? 'Erin Dale' : 'Ana Dale' }
        if (req.isNavigationRequest())
          return route.fulfill({
            contentType: 'text/html',
            body:
              '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>' +
              css +
              'body{padding:12px}</style><div id="app"></div><script>window.viewer=' +
              JSON.stringify(viewer) +
              '</script><script src="/app.js"></script>',
          })
        if (url.pathname === '/app.js') return route.fulfill({ contentType: 'text/javascript', body: js })
        let data = []
        try {
          const args = req.postDataJSON() ?? {}
          if (url.pathname === '/rest/v1/rpc/estimator_jobs') {
            data = await query(actor, 'select estimator_jobs($1,$2,$3,$4,$5,$6) as data', [
              args.p_query,
              args.p_history,
              args.p_offset,
              args.p_bid,
              args.p_customer,
              args.p_development,
            ])
          } else if (url.pathname === '/rest/v1/rpc/job_handoff') {
            data = await query(actor, 'select job_handoff($1,$2,$3) as data', [
              args.p_job,
              args.p_action ?? 'read',
              JSON.stringify(args.p_data ?? {}),
            ])
          } else if (url.pathname === '/rest/v1/jobs_ledger_thread_notes') {
            data = await query(
              actor,
              `select coalesce(jsonb_agg(q),'[]') data from (select n.*,jsonb_build_object('name',u.name) author from jobs_ledger_thread_notes n join users u on u.id=n.author_user_id where n.job_id=$1 order by n.created_at) q`,
              [url.searchParams.get('job_id').slice(3)],
            )
          } else if (url.pathname === '/rest/v1/jobs_ledger') data = [{ customer_name: 'Northline Builders', status: 'working' }]
          return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
        } catch (e) {
          errors.push(e.message)
          console.error(e.message)
          return route.fulfill({ status: 400, json: { message: 'Fixture query failed' } })
        }
      })
      await page.goto(origin + '/estimator-jobs')
      return page
    }
    const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
    const see = (p, s) => p.getByText(s, { exact: false }).first().waitFor({ state: 'visible' })
    async function shot(p, name) {
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + name)
      if (output) await p.screenshot({ path: path.join(output, name + '.png'), fullPage: true })
    }
    const est = await open(1, 'estimator', 1340)
    const choose = (p, n) => p.locator('.jh-job').filter({ hasText: n }).click()
    await choose(est, '1042')
    await see(est, 'Last worked')
    assert.equal(await est.getByText('Earlier office note').count(), 0)
    const box = est.locator('.jh-main textarea')
    await box.fill('Gate code 9090')
    await see(est, 'Keep entry codes out')
    assert(await est.getByRole('button', { name: 'Post note' }).isDisabled())
    const note = 'Claire confirmed the side entrance for tomorrow.'
    await box.fill(note)
    await choose(est, '1045')
    await click(est, 'Keep editing')
    assert.equal(await box.inputValue(), note)
    const crew = await open(2, 'helpers', 390)
    await see(crew, 'Earlier office note')
    assert.equal(await crew.getByRole('button', { name: 'Reveal' }).count(), 0)
    await click(est, 'Post note')
    await see(est, note)
    await shot(est, 'Estimator')
    await click(est, 'Add code')
    await est.getByLabel('Entry code').fill('DEMO-971')
    await click(est, 'Save access')
    await see(est, 'Manage')
    assert.equal(await est.getByText('DEMO-971').count(), 0)
    await choose(est, '1045')
    await see(est, 'Nothing shared yet.')
    assert.equal(await est.getByText(note).count(), 0)
    console.log(
      'PASS · estimator selected the right suite, protected draft, blocked a code in text, wrote one note and saved access',
    )
    await crew.evaluate((job) => window.signalNote(job), id(20))
    await see(crew, note)
    await crew.clock.fastForward(60001)
    await crew.getByRole('button', { name: 'Reveal' }).waitFor()
    await see(crew, 'Earlier office note')
    await see(crew, 'Site access updated.')
    await shot(crew, 'Field crew')
    await click(crew, 'Reveal')
    await see(crew, 'DEMO-971')
    await crew.evaluate(() => window.dispatchEvent(new Event('blur')))
    await crew.getByText('DEMO-971').waitFor({ state: 'detached' })
    await click(crew, 'Reveal')
    await see(crew, 'DEMO-971')
    await crew.waitForFunction(() => !document.body.innerText.includes('DEMO-971'), null, { timeout: 18000 })
    assert(!(await crew.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes('DEMO-971'))))
    await choose(est, '1042')
    await see(est, 'Manage')
    await box.fill('Draft while awaiting a reply')
    await crew.locator('.jh summary').click()
    await crew.locator('.jh textarea').fill('We have the side entrance. Thank you.')
    await click(crew, 'Share with estimating')
    await see(crew, 'Posted to the job thread.')
    await est.clock.fastForward(60001)
    await see(est, 'We have the side entrance.')
    assert.equal(await box.inputValue(), 'Draft while awaiting a reply')
    await box.fill('')
    console.log('PASS · Job Mode read the shared job thread, revealed, re-masked and replied across two browser contexts')
    await click(est, 'Manage')
    await click(est, 'Remove')
    await click(est, 'Remove access')
    await see(est, 'Add code')
    await crew.evaluate((job) => window.signalNote(job), id(20))
    await crew.clock.fastForward(60001)
    await crew.getByRole('button', { name: 'Reveal' }).waitFor({ state: 'detached' })
    await see(crew, 'Site access removed.')
    assert.equal(await crew.getByRole('button', { name: 'Reveal' }).count(), 0)
    const office = await open(4, 'assistant', 800)
    await office.locator('.jh summary').click()
    const other = await open(12, 'estimator', 360)
    await see(other, 'Nothing matched')
    await office.locator('.jh-row').filter({ hasText: 'Parker' }).getByRole('button').click()
    await see(office, 'Remove link')
    await other.reload()
    await choose(other, '1042')
    await see(other, 'Last worked')
    await shot(other, 'Estimator phone')
    await click(office, 'Remove link')
    await office.getByText('Remove link').waitFor({ state: 'detached' })
    await other.clock.fastForward(60001)
    await see(other, 'Job unavailable.')
    assert.deepEqual(errors, [])
    console.log('PASS · removal, office delegation, 360px estimator and revocation')
  } finally {
    await browser.close()
    await db.close()
  }
})().catch((e) => {
  console.error(e.message.slice(0, 1800))
  process.exitCode = 1
})
