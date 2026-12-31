import {QuickRfi} from './QuickRfi'
import {planAdvice} from '../../lib/bids/answerAdvice'
import { PriorityLabel } from './AstraPriorities'
import { planFindings, type AstraLine } from '../../lib/bids/astraBid'
import { AstraSource } from './AstraSource'

const roles = { description: 'Description', installation: 'Installation detail' } as const

export function AstraCountSources({ bid, digest, line }: { bid: string; digest: string; line: AstraLine }) {
  const findings = planFindings(line)
  return <span className="astra-count-sources" role="group" aria-label={line.name + ' plan sources'}>
    {line.planCheck ? <span className="astra-plan-check">
      {line.planCheck.comparison && <span><strong>Plan check</strong> · {line.planCheck.comparison}</span>}
      {findings.map(({ key, title, text, priority }) => <span key={key} className="astra-finding">
        <PriorityLabel priority={priority} />
        <span><strong>{key === 'cost' && priority ? 'Cost note' : title}</strong> · {text}</span>
      </span>)}
    </span> : <small>Check this count on PDF page {line.page}. Astra has no saved comparison.</small>}
    <AstraSource bid={bid} digest={digest} line={line} label="Quantity" />
    {(['description', 'installation'] as const).map(role => {
      const links = line.links?.filter(link => link.role === role) ?? []
      const label = roles[role]
      if (!links.length) return <small key={role}>{label} · Not cited</small>
      return links.map(({ page, source }) =>
        <AstraSource key={role + page + source} bid={bid} digest={digest} label={label}
          line={{ count: line.count, name: line.name + ' · ' + label, page, source }} />)
    })}
    {findings.length>0&&<QuickRfi bidId={bid} question={line.name+' · '+findings[0]!.title} advice={planAdvice(line)}
       sheet={'PDF '+line.page}
       seed={'Please confirm the required scope and installation detail for '+line.name+'.'}
       count={line.count} rate={line.rate}
       evidence={<><p>{line.planCheck?.comparison??line.source}</p>{findings.map(f=><div key={f.key}><b>{f.title}</b> · {f.text}</div>)}
        <AstraSource bid={bid} digest={digest} line={line} label="Quantity"/>
        {line.links?.map(l=><AstraSource key={l.role+l.page+l.source} bid={bid} digest={digest} line={{...line,source:l.source,page:l.page}} label={roles[l.role]}/>)}</>}/>}
  </span>
}
