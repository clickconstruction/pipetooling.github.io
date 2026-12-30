import { useEffect, useState } from 'react'
import { Paperclip, X } from 'lucide-react'
import { EmptyState } from '../../EmptyState'
import {
  findQuestionSources, openQuestionSource, sourceCaption, sourceKey,
  type SavedSource, type QuestionSource, type SourceContent,
} from '../../../lib/legal/discoverySources'
import { btn, btnPrimary, sheetInput } from './legalDeskShared'

function Label({source:s}:{source:QuestionSource}) {
  return <span className="ld-src-label"><strong>{s.filename || s.title}</strong>
    <small>{sourceCaption(s)}{s.filename && ' · '+s.title}</small></span>
}

function Preview({matter,source}:{matter:string;source:QuestionSource}) {
  const [value,set]=useState<SourceContent | null>()
  useEffect(()=>{
    let active=true
    let url=''
    void openQuestionSource(matter,source).then(content=>{
      if(!active) return
      if(content.file) url=URL.createObjectURL(content.file)
      set({...content,url:url || content.url})
    }).catch(()=>{ if(active) set(null) })
    return ()=>{active=false; if(url) URL.revokeObjectURL(url)}
  },[matter,source])
  if(value===undefined) return <p role="status">Opening source…</p>
  if(!value) return <p role="alert">Source unavailable. Refresh questions to check access.</p>
  return <div className="ld-src-content">
    {value.url && <a href={value.url} target="_blank" rel="noopener noreferrer"
      download={value.file?.type==='application/octet-stream' ? value.name : undefined}>
      {value.file?.type==='application/octet-stream' ? 'Download' : 'Open'} {value.name || 'file'}</a>}
    {value.file?.type.startsWith('image/') && <img src={value.url} alt={value.name || 'Cited attachment'} />}
    <div>{value.text}</div>
  </div>
}

export function QuestionCitations({matter,sources,role}:{matter:string;sources:SavedSource[];role:'question'|'answer'}) {
  const heading = role==='answer' ? 'Answer sources' : 'Question sources'
  const [expanded,setExpanded]=useState('')
  if(!sources.length) return null
  return <section aria-label={heading} className="ld-src-saved">
    <strong>{heading} · {sources.length}</strong>
    {sources.map((s,i)=>{
      if(s.kind==='restricted') return <p key={i}>Restricted or unavailable source</p>
      const key=sourceKey(s)
      const open=key===expanded
      return <div key={key}>
        <button type="button" aria-expanded={open} className="ld-src-line" onClick={()=>setExpanded(open?'':key)}>
          <Paperclip aria-hidden size={15}/><Label source={s}/><span>{open?'Close':'View'}</span>
        </button>
        {open && <Preview matter={matter} source={s}/>}
      </div>
    })}
  </section>
}

type SourceTab = QuestionSource['kind'] | 'question'
type Props = {
  forAnswer?: SavedSource[]
  matter:string; existing?:SavedSource[]; selected:QuestionSource[]; onSelect:(items:QuestionSource[])=>void
  save?:()=>void; disabled:boolean
}
export function SourcePicker({matter,existing=[],selected,onSelect,save,disabled,forAnswer}:Props) {
  const reuse = forAnswer?.filter((s):s is QuestionSource => s.kind!=='restricted') ?? []
  const action = forAnswer ? 'Cite answer sources' : save ? 'Cite question sources' : 'Cite sources'
  const [open,setOpen]=useState(false)
  const [kind,setKind]=useState<SourceTab>(reuse.length ? 'question' : 'archive')
  const [query,setQuery]=useState('')
  const [offset,setOffset]=useState(0)
  const [results,setPage]=useState<Awaited<ReturnType<typeof findQuestionSources>>|null>()
  const [preview,setPreview]=useState('')
  const [retry,setRetry]=useState(0)
  const page = kind==='question' ? { choices:reuse, more:false } : results
  useEffect(()=>{
    if(!open || kind==='question') return
    let active=true
    setPage(undefined)
    setPreview('')
    const timer=setTimeout(()=>{void findQuestionSources(matter,kind,query.trim(),offset)
      .then(v=>{if(active)setPage(v)}).catch(()=>{if(active)setPage(null)})},query ? 230 : 0)
    return ()=>{active=false;clearTimeout(timer)}
  },[matter,kind,query,offset,open,retry])
  const pending=new Set(selected.map(sourceKey))
  const saved=new Set(existing.flatMap(s=>s.kind==='restricted'?[]:[sourceKey(s)]))
  function choose(s:QuestionSource) {
    const key=sourceKey(s)
    onSelect(pending.has(key)?selected.filter(t=>sourceKey(t)!==key):[...selected,s])
  }
  function changeTab(k:SourceTab) {
    if (k===kind) return
    setPreview('')
    setPage(undefined)
    setKind(k)
    setOffset(0)
    setQuery('')
  }
  return <div className="ld-src-picker" role="group" aria-label={action}>
    <button style={btn} type="button" disabled={disabled} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Paperclip size={15} aria-hidden/>{open?'Close source list':action}</button>
    {forAnswer && selected.length>0 && <strong>Answer sources · {selected.length}</strong>}
    {selected.map(s=><div key={sourceKey(s)} className="ld-src-line">
      <Label source={s}/><button style={btn} type="button" disabled={disabled} aria-label={'Remove '+(s.filename||s.title)}
        onClick={()=>choose(s)}><X size={16} aria-hidden/></button>
    </div>)}
    {open && <div className="ld-src-choices">
      <p>{forAnswer ? 'Choose up to 12 records that support your answer. These save with your answer.'
        : 'Choose up to 12 records that prompted this question.'} Each reader needs access to open a source.</p>
      <div className="ld-question-filters">
        {reuse.length>0 && <button type="button" aria-pressed={kind==='question'} onClick={()=>changeTab('question')}>From question</button>}
        <button type="button" aria-pressed={kind==='archive'} onClick={()=>changeTab('archive')}>Mail &amp; attachments</button>
        <button type="button" aria-pressed={kind==='document'} onClick={()=>changeTab('document')}>Evidence</button>
        {kind!=='question' && <input type="search" aria-label="Search sources" value={query} placeholder={kind==='document'?'Search titles':'Search mail'}
          style={{...sheetInput,minWidth:0,maxWidth:'100%'}} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}
          onChange={e=>{setOffset(0);setQuery(e.target.value)}}/>}
      </div>
      {page===undefined ? <p role="status">Looking for sources…</p> : !page ?
        <p role="alert">{kind==='archive'?'Private mail unavailable. Check your access or choose Evidence.':'Evidence unavailable.'}
          {' '}<button type="button" style={btn} onClick={()=>setRetry(x=>x+1)}>Retry</button></p> :
        !page.choices.length ? <EmptyState compact main="No matching sources." next={query
          ? {label:'Clear search',onPress:()=>{setOffset(0);setQuery('')}}
          : {label:kind==='archive'?'Check evidence':'Check mail',onPress:()=>changeTab(kind==='archive'?'document':'archive')}}/> :
        <div className="ld-src-list">{page.choices.map(s=>{
          const key=sourceKey(s)
          const used=saved.has(key)
          const onQuestion=kind!=='question' && reuse.some(r=>sourceKey(r)===key)
          return <div key={key}>
            <div className="ld-src-line">
              <label><input type="checkbox" checked={used||pending.has(key)}
                disabled={disabled||used||(!pending.has(key)&&selected.length>=12)} onChange={()=>choose(s)}/>
                <Label source={s}/>{used && <small>Cited</small>}{onQuestion && <small>On question</small>}</label>
              <button type="button" style={btn} aria-expanded={preview===key}
                onClick={()=>setPreview(preview===key?'':key)}>{preview===key?'Close':'Preview'}</button>
            </div>
            {preview===key && <Preview matter={matter} source={s}/>}
          </div>
        })}</div>}
      {(offset>0||page?.more) && <div className="ld-question-filters">
        <button type="button" disabled={!offset} onClick={()=>setOffset(offset-12)}>Previous</button>
        <span>Page {offset/12+1}</span>
        <button type="button" disabled={!page?.more} onClick={()=>setOffset(offset+12)}>Next</button>
      </div>}
    </div>}
    {save && selected.length>0 && <button type="button" style={btnPrimary} disabled={disabled} onClick={save}>
      Add {selected.length} {selected.length===1?'citation':'citations'}</button>}
  </div>
}
