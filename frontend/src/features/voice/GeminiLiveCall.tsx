/** Starts Gemini Live on open and releases its transcript when the call ends. */
import {useEffect,useRef,useState} from 'react'
import type {Module} from '../../services/api'
import {createGeminiLive,type LiveTranscript} from './gemini-live-client'

export function GeminiLiveCall({module,language,onTurn,onDone}:{
  module:Module;language?:string;onTurn:(turn:LiveTranscript,incomplete?:boolean)=>void;onDone:()=>void;
}){
  const call=useRef<ReturnType<typeof createGeminiLive>|null>(null)
  const [state,setState]=useState('Connecting…')
  const [muted,setMuted]=useState(false)
  const completed=useRef<LiveTranscript[]>([])
  const partial=useRef<LiveTranscript|null>(null)

  useEffect(()=>{
    const live=createGeminiLive({module,language,consent:true,onState:setState,
      onProgress:turn=>{partial.current=turn},
      onTurn:turn=>{completed.current.push(turn)},
    })
    call.current=live
    void live.start()
    return ()=>live.close()
  },[module,language])

  function end(){
    call.current?.close()
    completed.current.forEach(turn=>onTurn(turn))
    const remaining=partial.current
    if(remaining&&(remaining.input.trim()||remaining.output.trim()))onTurn(remaining,true)
    onDone()
  }

  return <div className="voice-live-controls">
    <p role="status">{state}</p>
    {['Connecting…','Listening','Speaking','Muted','Reconnecting…'].includes(state)&&
      <button type="button" className="secondary" aria-pressed={muted} onClick={()=>{call.current?.mute(!muted);setMuted(!muted)}}>{muted?'Unmute':'Mute'}</button>}
    <button type="button" className="secondary" onClick={end}>End voice mode</button>
  </div>
}
