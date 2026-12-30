import type { MatterArgs, MatterContext } from './matterContext.ts'

// These are handoffs, never a grant of authority or a generic tool dispatcher.
const routes = [
  { workflow: 'paper', tab: 'paper', reads: ['read_lien_filings', 'compare_contract_terms', 'get_public_bond_review'],
    plans: ['plan_lien_filing', 'plan_lien_service', 'plan_matter_statement'],
    review: 'Verify job, dates and supporting documents. Recording a past event does not file or mail anything.' },
  { workflow: 'packet', tab: 'firm', reads: ['get_matter_document', 'read_rows'],
    plans: ['plan_matter_narrative', 'plan_gap_answer'],
    review: 'Check holds, contents, recipient and jobs in the print preview. Print and file in the desk. Review portal access separately.' },
  { workflow: 'requests', tab: 'firm', reads: ['read_rows'], tables: ['legal_matter_entries'],
    plans: ['plan_matter_questions', 'plan_matter_plan_item', 'plan_matter_event'],
    review: 'Use Next actions for internal AI questions. Answer the original request in Firm & costs. A timeline entry cannot answer or acknowledge a question.' },
  { workflow: 'records', tab: 'communications',
    reads: ['find_job_conversations','search_project_mail','search_project_texts','get_matter_communications','read_evidence_page','get_matter_watchlist','get_matter_monitor','get_matter_storage','get_matter_case_file'],
    plans: ['plan_matter_sources','plan_matter_import','plan_evidence_import','plan_matter_watch','plan_matter_match','plan_matter_visibility','plan_matter_link','plan_matter_merge'],
    review: 'Check source access and coverage before importing reviewed copies. Keep job-visible tagging and disclosure separate.' },
  { workflow: 'resolution', tab: 'account', reads: ['reconcile_pay_apps','read_rows'], tables: ['legal_matters'],
    plans: ['plan_matter_plan_item'],
    review: 'Verify claim jobs and agreed allocations in Account. Recording a reminder does not post a payment, reduce invoices or close a case.' },
  { workflow: 'directory', tab: 'account', reads: ['find_job','resolve_project_scope','read_rows'],
    tables: ['legal_firms','legal_firm_counties'], plans: ['plan_matter_intake','plan_matter_jobs'],
    review: 'Confirm the payer first. Private job links do not change financial membership. Use Manage jobs for that decision.' },
]
export const deskWorkflowNames = routes.map(r => r.workflow)

export async function legalDeskWorkflows(args: MatterArgs, scopeRpc: MatterContext['archive']) {
  if (Object.keys(args).some(key => !['workflow','job_id','matter_id'].includes(key)) ||
    (args.workflow !== undefined && !deskWorkflowNames.includes(String(args.workflow))) ||
    (args.workflow !== undefined && typeof args.workflow !== 'string') ||
    (args.matter_id !== undefined && (!args.job_id || typeof args.matter_id !== 'string' || !args.matter_id.trim())) ||
    (args.job_id !== undefined && (typeof args.job_id !== 'string' || !args.job_id.trim())))
    throw new Error('Choose a workflow and optionally a job. A matter must be checked against a job.')
  const scope = args.job_id ? await scopeRpc('resolve_project_scope', {
    job_id: args.job_id, ...(args.matter_id ? { matter_id: args.matter_id } : {}),
  }) : null
  if (scope && (scope.error || scope.job_id !== args.job_id || typeof scope.payer_key !== 'string' || !scope.payer_key ||
    (args.matter_id && scope.matter_id !== args.matter_id))) throw new Error('Could not verify the job and payer. Check the scope again.')
  const account = scope?.matter_id && typeof scope.payer_key === 'string' ? scope.payer_key : null
  return {
    read_only: true,
    context: scope && { job_id: scope.job_id, payer_key: scope.payer_key, matter_id: scope.matter_id ?? null, stage: scope.stage ?? null },
    scope_note: 'A payer match alone does not confirm a claim job or source access. Verify both in the desk.',
    confirmation: 'Review the plan before any separate apply call with identical inputs and its plan_hash. Permissions are checked again.',
    workflows: routes.filter(r => !args.workflow || args.workflow === r.workflow).map(r => ({
      ...r, href: account ? '/legal-desk?account=' + encodeURIComponent(account) + '&tab=' + r.tab : '/legal-desk',
      apply_after_review: r.plans.map(plan => plan.replace(/^plan_/, 'apply_')),
    })),
  }
}
