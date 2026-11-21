/** Connects the browser to the temporary loopback conversation API.
 * It reads streamed reply fragments and reports completion to the chat controls.
 */

import { ApiError, type Language, type Module, type Profile, type Reply, type Session } from './api'

const previewDemo=import.meta.env.VITE_AYU_PREVIEW_DEMO==='true'
const root = previewDemo?'/api/preview/ayu/':'/api/dev/ayu/'
export interface RecentPreviewTurn {role:'user'|'assistant';text:string}
export type LocalReplyLanguage = Language | 'od-Latn'
export interface LocalStatus {
  enabled: boolean; preview?:boolean; authRequired: boolean; persistent: boolean; profile: Profile
  llm: { tann: boolean; mann: boolean; provider: string; remote: boolean; model?: string; hostedProfileContext?:boolean }
  rag: { ready: boolean; count: number; passages: number; vectors: number; documentVectors: number; method: string }
  voice: { enabled: boolean; stt: boolean; localStt: boolean; model: string; edge: boolean; browserPlayback: boolean; localTts?: boolean }
}

async function call(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  headers.set(previewDemo?'X-Ayu-Preview':'X-Ayu-Development', '1')
  try {
    const response = await fetch(root + path, { ...options, headers, cache: 'no-store', redirect: 'error' })
    if (!response.ok) {
      const issue = (await response.json().catch(() => null))?.error
      throw new ApiError(response.status, issue?.code ?? 'request_failed', issue?.message ?? 'Local service unavailable.')
    }
    return response
  } catch (error) {
    if (options.signal?.aborted || error instanceof ApiError) throw error
    throw new ApiError(0, 'connection', 'Could not reach the local AyuMitra backend.')
  }
}

const post = (body: object) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
export const localStatus = (): Promise<LocalStatus> => call('status').then(response => response.json())
type Sources = NonNullable<Reply['evidence']>['sources']
export const knowledgeFixtures = (): Promise<Record<Module, string[]>> =>
  call('knowledge-fixtures').then(response => response.json()).then(value => value.fixtures)
export const knowledgeSearch = (module: Module, text: string, signal: AbortSignal):
  Promise<{ sources: Sources; eligibleSources: Sources; eligible: boolean; method: string }> =>
  call('knowledge-search', { ...post({ module, text }), signal }).then(response => response.json())
export const localSpeech = (route: string, body: BodyInit, type: string, signal: AbortSignal) =>
  call('speech/' + route, { method: 'POST', body, signal, headers: { 'Content-Type': type, 'X-Ayu-Synthetic': 'true' } })

export function createLocalConversationClient(context:(module?:Module,text?:string,sessionId?:string)=>{userProfileContext?:unknown;minorMode?:boolean}=()=>({})) {
 const sessionModules=new Map<string,Module>()
 const histories=new Map<string,{recentHistory:RecentPreviewTurn[];historyReceipt?:string}>()
 return {
  startSession: (data: { module: Module; profileId: string; mode: string }): Promise<Session> =>
    call('sessions', post({ module: data.module })).then(response => response.json()).then((session:Session)=>{sessionModules.set(session.id,data.module);return session}),
  endSession: (id: string): Promise<{ status: 'ended' }> =>
    call('sessions/' + id + '/end', post({})).then(response => response.json()).finally(()=>{sessionModules.delete(id);histories.delete(id)}),
  async sendMessage(id: string, text: string, _saved: boolean, signal: AbortSignal,
    update?: (text: string) => void, externalConsent = false, language?: LocalReplyLanguage, turnId?: string): Promise<Reply> {
    const supplied=context(sessionModules.get(id),text,id)
    const raw=supplied.userProfileContext as Record<string,unknown>|undefined
    const allowedSubject=(v:unknown)=>{if(!v||typeof v!=='object')return undefined;const r=v as Record<string,unknown>;return Object.fromEntries(['relationship','age','gender','heightCm','weightKg','bmi','bmiCategory','ongoingMedications','conditions','surgeries','allergies','additionalNotes'].filter(k=>k in r).map(k=>[k,r[k]]))}
    const profile=raw?Object.fromEntries(['age','gender','language','healthConsent','heightCm','weightKg','bmi','bmiCategory','ongoingMedications','conditions','surgeries','allergies','additionalNotes','activeSubject'].filter(key=>key in raw).map(key=>[key,key==='activeSubject'?allowedSubject(raw[key]):raw[key]])):undefined
    const previous=histories.get(id)
    const options = post({ ...(previewDemo?{recentHistory:previous?.recentHistory??[],historyReceipt:previous?.historyReceipt}:{}),text, externalConsent, language, turnId, minorMode:supplied.minorMode, ...(profile?{userProfileContext:profile}:{}) })
    const response = await call('sessions/' + id + '/messages', {
      ...options, signal, headers: { ...options.headers, Accept: 'application/x-ndjson' },
    })
    if (!response.body) throw new ApiError(502, 'invalid_response', 'The model returned no stream.')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let partial = ''
    let buffer = ''
    try {
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })
        if (buffer.length > 65536) break
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line) continue
          const item = JSON.parse(line)
          if (item.error) throw new ApiError(item.status, item.error.code, item.error.message)
          if (item.reply) {
            if(previewDemo){
              const recentHistory=(item.reply.recentHistory??[]).slice(-6) as RecentPreviewTurn[]
              histories.set(id,{recentHistory,historyReceipt:item.reply.historyReceipt})
            }
            return item.reply
          }
          if (typeof item.delta === 'string') { partial += item.delta; update?.(partial) }
        }
      }
    } catch (error) {
      if (error instanceof ApiError || signal.aborted) throw error
    } finally {
      void reader.cancel().catch(() => {})
    }
    throw new ApiError(502, 'stream_interrupted', 'The reply stream stopped. Retry to start a new attempt.')
  },
}
}
export const localConversationClient = createLocalConversationClient()
