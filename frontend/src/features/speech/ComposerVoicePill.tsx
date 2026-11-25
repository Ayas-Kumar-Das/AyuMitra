/** Records composer dictation and returns editable text after a confirmed stop. */
import {useEffect,useRef,useState} from 'react'
import VoicePill from '../../components/VoicePill.jsx'
import {localSpeech} from '../../services/temporaryChatClient'
import {createBrowserDictation} from '../../services/browserSpeech'
import {useMicrophoneLevel} from './microphone-level'
import {startRecording} from './recording'

export function ComposerVoicePill({hosted,browser,disabled,language,onText}:{
  hosted:boolean;browser:boolean;disabled:boolean;language?:string;onText:(text:string)=>void
}){
  const operation=useRef<AbortController|null>(null)
  const recorder=useRef<Awaited<ReturnType<typeof startRecording>>|null>(null)
  const paused=useRef(false)
  const [level,setLevel]=useState(0)
  const [stopSignal,setStopSignal]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const recognizer=useRef(createBrowserDictation())
  const words=useRef(''), confirming=useRef(false)
  const [listening,setListening]=useState(false)
  const browserLevel=useMicrophoneLevel(browser&&listening)
  useEffect(()=>()=>{operation.current?.abort();recognizer.current.dispose()},[])
  function recognize(){
    setListening(true)
    recognizer.current.start({lang:language,
      onFinal:text=>{words.current=[words.current,text].filter(Boolean).join(' ')},
      onError:message=>setError(message),
      onEnd:()=>{
        setListening(false)
        if(confirming.current){confirming.current=false;if(words.current.trim())onText(words.current.trim());words.current=''}
        else setStopSignal(value=>value+1)
      },
    })
  }
  function start(){
    const controller=new AbortController()
    operation.current?.abort()
    operation.current=controller
    paused.current=false
    setError('');setLevel(0)
    if(browser){words.current='';confirming.current=false;recognize();return}
    void startRecording(controller.signal,()=>setStopSignal(value=>value+1),setLevel).then(recording=>{
      if(controller.signal.aborted)return
      recorder.current=recording
      if(paused.current)recording.pause()
    }).catch(failure=>{
      if(controller.signal.aborted)return
      setError((failure as Error).message)
      controller.abort()
      setStopSignal(value=>value+1)
    })
  }
  async function stop(reason:string){
    if(browser){
      setListening(false)
      if(!['tap','key','release','limit'].includes(reason)){recognizer.current.dispose();words.current='';return}
      if(listening&&!paused.current){confirming.current=true;recognizer.current.stop();return}
      if(words.current.trim())onText(words.current.trim())
      words.current=''
      return
    }
    const controller=operation.current
    const recording=recorder.current
    recorder.current=null
    if(!controller||controller.signal.aborted)return
    if(!recording||!['tap','key','release','limit'].includes(reason)){
      controller.abort()
      return
    }
    setBusy(true)
    try{
      const blob=recording.stop()
      const hint=language?.startsWith('hi')||language==='hinglish'?'hi':language==='en'?'en':'auto'
      const response=hosted
        ?await fetch('/api/voice/transcribe?language='+hint,{method:'POST',body:blob,signal:controller.signal,
          headers:{'Content-Type':'audio/wav','X-Ayu-Dictation-Consent':'1'}})
        :await localSpeech('transcribe?language='+hint,blob,'audio/wav',controller.signal)
      const result=await response.json()
      if(!response.ok)throw new Error(result.error?.message||'Dictation is unavailable.')
      controller.signal.throwIfAborted()
      const text=typeof result.text==='string'?result.text.trim():''
      if(!text)throw new Error('No speech was recognized. Try a short recording again.')
      onText(text)
    }catch(failure){
      if(!controller.signal.aborted)setError((failure as Error).message)
    }finally{
      if(!controller.signal.aborted)setBusy(false)
    }
  }
  return <>
    <VoicePill className="composer-voice-pill" accentColor="#02456d" iconColor="#02456d" background="#f4efe6" size={32} shape="pill"
      reactive="live" waveform showTime level={browser?browserLevel:level} stopSignal={stopSignal} disabled={disabled||busy} ariaLabel="Dictate message"
      shortcut="Ctrl+Shift+D" onStart={start} onPause={value=>{
        paused.current=value
        if(browser){if(value){recognizer.current.dispose();setListening(false)}else recognize();return}
        if(value)recorder.current?.pause();else recorder.current?.resume()
      }}
      onStop={({reason})=>void stop(reason)}/>
    {busy&&<small className="dictation-status" role="status">Transcribing…</small>}
    {error&&<small className="dictation-status" role="alert">{error}</small>}
  </>
}
