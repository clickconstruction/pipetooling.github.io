import { planFindings, type AstraLine } from '../../lib/bids/astraBid'
import { AstraSource } from './AstraSource'

const roles = { description: 'Description', installation: 'Installation detail' } as const

export function AstraCountSources({ bid, digest, line }: { bid: string; digest: string; line: AstraLine }) {
  const findings = planFindings(line)
  return <span className="astra-count-sources" role="group" aria-label={line.name + ' plan sources'}>
    {line.planCheck ? <span className={'astra-plan-check' + (findings.length ? ' has-findings' : '')}>
      {line.planCheck.comparison && <span><strong>Plan check</strong> · {line.planCheck.comparison}</span>}
      {findings.map(({ title, text }) => <span key={title}><strong>{title}</strong> · {text}</span>)}
    </span> : <small>Open the page links to compare manually. Astra has no saved comparison.</small>}
    <AstraSource bid={bid} digest={digest} line={line} label="Quantity" />
    {(['description', 'installation'] as const).map(role => {
      const links = line.links?.filter(link => link.role === role) ?? []
      const label = roles[role]
      if (!links.length) return <small key={role}>{label} · Not cited</small>
      return links.map(({ page, source }) =>
        <AstraSource key={role + page + source} bid={bid} digest={digest} label={label}
          line={{ count: line.count, name: line.name + ' · ' + label, page, source }} />)
    })}
  </span>
}
