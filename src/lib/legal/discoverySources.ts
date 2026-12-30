import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { ArchiveItem } from './matterArchive'

export type QuestionSource = {
  kind:'document' | 'archive'
  id:string
  title:string
  sender?:string
  date?:string
  digest?:string
  part_id?:string
  filename?:string
}
export type SavedSource = QuestionSource | { kind:'restricted' }
export const sourceRef = ({ kind, id, part_id }:QuestionSource) => ({ kind, id, ...(part_id ? { part_id } : {}) })
export const sourceKey = (s:QuestionSource) => JSON.stringify(sourceRef(s))
export function sourceCaption(s:QuestionSource) {
  return [s.kind === 'document' ? 'Evidence' : s.filename ? 'Attachment' : 'Message',
    s.date && (s.date.length === 10 ? s.date : calendarYmdInAppTzFromIso(s.date)), s.sender].filter(Boolean).join(' · ')
}

export function archiveChoices(item: ArchiveItem): QuestionSource[] {
  const message:QuestionSource = { kind:'archive', id:item.id, title:item.subject || item.channel,
    sender:item.sender, date:item.sent_at, digest:item.digest }
  return [message,...(item.files ?? []).filter(f => f.available).map(f => ({...message,part_id:f.part_id,filename:f.name}))]
}

export async function findQuestionSources(matter:string,kind:QuestionSource['kind'],words:string,offset:number) {
  const limit=12
  if (kind === 'archive') {
    const { archiveSearch } = await import('./matterArchiveIo')
    const result = await archiveSearch(matter,{q:words,view:'all',limit,offset})
    return { choices: result.items.flatMap(archiveChoices), more: offset + result.items.length < result.total }
  }
  const { supabase } = await import('../supabase')
  let query = supabase.from('legal_matter_documents').select('id,title,dated_on')
    .eq('matter_id',matter).is('voided_at',null).order('added_at',{ascending:false}).order('id')
  if (words) query=query.ilike('title','%'+words+'%')
  const {data,error}=await query.range(offset,offset+limit)
  if (error || !data) throw Error('Evidence unavailable')
  return { choices:data.slice(0,limit).map(d=>({kind,id:d.id,title:d.title,date:d.dated_on ?? undefined})),more:data.length>limit }
}

export type SourceContent = { text:string; file?:Blob; url?:string; name?:string }
export async function openQuestionSource(matter:string,s:QuestionSource):Promise<SourceContent> {
  if (s.kind === 'document') {
    const { supabase } = await import('../supabase')
    const { legalMatterDocumentLink, readLegalMatterDocumentText } = await import('./legalMatterDocumentsIo')
    const {data,error}=await supabase.from('legal_matter_documents')
      .select('text_document_id,storage_path,original_name,shows')
      .eq('matter_id',matter).eq('id',s.id).is('voided_at',null).single()
    if(error || !data) throw Error('Evidence unavailable')
    if(data.text_document_id) return {text:await readLegalMatterDocumentText(supabase,data.text_document_id)}
    return {text:data.shows,url:await legalMatterDocumentLink(supabase,data.storage_path),name:data.original_name}
  }
  const { archiveSearch } = await import('./matterArchiveIo')
  const {items} = await archiveSearch(matter,{id:s.id})
  const item=items[0]
  if(!item || !s.digest || item.digest!==s.digest) throw Error('Message unavailable')
  const text = [item.sender+' → '+item.recipients.join(', '), item.body].filter(Boolean).join('\n\n')
  if(!s.part_id) return {text}
  const part=item.files?.find(f=>f.part_id===s.part_id)
  if(!part?.content_base64 || part.name!==s.filename) throw Error('File unavailable')
  const bytes=Uint8Array.from(atob(part.content_base64),c=>c.charCodeAt(0))
  const type=['application/pdf','image/png','image/jpeg','image/webp'].includes(part.mime_type) ? part.mime_type : 'application/octet-stream'
  return {text, file:new Blob([bytes],{type}), name:part.name}
}
