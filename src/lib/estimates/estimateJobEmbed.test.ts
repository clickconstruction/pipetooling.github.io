import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * `estimates` holds two keys to `jobs_ledger` since v2.9554: `job_ledger_id` (the job it is on) and
 * `contract_job_id` (the job a change order is for). A read of estimates that embeds the job with no key named is
 * refused by the API ("more than one relationship was found"), and the page shows no row. Finding 1058: the push
 * of the second key took the Estimates page down until every embed named `estimates_job_ledger_id_fkey`.
 * This reads the source for a read of estimates that embeds `jobs_ledger(` with no key.
 */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sourceFiles(path, out)
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes('types/database')) out.push(path)
  }
  return out
}

const UNKEYED = /(^|[^_a-zA-Z!])jobs_ledger ?\(/

describe('a read of estimates names the key when it embeds the job', () => {
  it('finds no unkeyed jobs_ledger( within a read of estimates', () => {
    const found: string[] = []
    for (const file of sourceFiles(join(process.cwd(), 'src'))) {
      const lines = readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (!UNKEYED.test(line)) return
        const before = lines.slice(Math.max(0, i - 6), i + 1).join('\n')
        if (/from\(['"]estimates['"]\)/.test(before)) found.push(`${file.replace(process.cwd() + '/', '')}:${i + 1}`)
      })
    }
    expect(found).toEqual([])
  })

  it('keeps the key on the estimate page, whose select is a constant away from its read', () => {
    const text = readFileSync(join(process.cwd(), 'src/hooks/useEstimateDetailData.ts'), 'utf8')
    expect(text).toContain("const detailSelect = '*, jobs_ledger!estimates_job_ledger_id_fkey(hcp_number)'")
    expect(UNKEYED.test(text.split('\n').filter((l) => l.includes('hcp_number')).join('\n'))).toBe(false)
  })
})
