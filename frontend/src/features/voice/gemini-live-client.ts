/** Owns microphone capture, ephemeral Live WebSockets and queued PCM playback. */
import workletUrl from './pcm-capture-worklet.js?url'
import type { Citation, Module } from '../../services/api'
import { stopBrowserTts } from '../../services/browserSpeech'

export type LiveTranscript = { input:string; output:string; citations:Citation[]; safety?:string }
type LiveMessage = {
  setupComplete?: object
  goAway?: object
  sessionResumptionUpdate?: {resumable?:boolean; newHandle?:string}
  toolCall?: {functionCalls?:{id:string;name:string;args?:{query?:string}}[]}
  toolCallCancellation?: {ids?:string[]}
  serverContent?: {inputTranscription?:{text?:string};outputTranscription?:{text?:string}
    modelTurn?:{parts?:{inlineData?:{data:string;mimeType?:string}}[]};interrupted?:boolean;turnComplete?:boolean}
}
type Token = {token:string; session:string; setup:object}
const endpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained'
const empty = ():LiveTranscript=>({input:'',output:'',citations:[]})

export function createGeminiLive(options:{module:Module;gender:'male'|'female';language?:string;consent:true;
  onState:(state:string)=>void; onInputLevel?:(level:number)=>void; onOutputLevel?:(level:number)=>void; onProgress:(turn:LiveTranscript)=>void; onTurn:(turn:LiveTranscript)=>void}){
  const abort = new AbortController()
  const settling = new Set<Promise<void>>()
  const playing = new Set<AudioBufferSourceNode>()
  let outputMeter:AnalyserNode|undefined,meterTimer:number|undefined
  let fallback:ScriptProcessorNode|undefined,captureTimer:number|undefined
  let micSource:MediaStreamAudioSourceNode|undefined, silentOutput:GainNode|undefined
  let audio:AudioContext|undefined,stream:MediaStream|undefined,node:AudioWorkletNode|undefined
  let socket:WebSocket|undefined, id:string|undefined, resume:string|undefined, ready=false, muted=false, finishing=false
  let retries=0, nextStartTime=0, turn=empty(), epoch=0, safetyTimer:number|undefined, connectionTimer:number|undefined
  const send=(data:object)=>{ if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(data)) }
  async function post<T>(path:string,data:object):Promise<T>{
    const response=await fetch('/api/voice/live-'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Ayu-Development':'1'},body:JSON.stringify(data),signal:path==='safety'?AbortSignal.any([abort.signal,AbortSignal.timeout(3000)]):abort.signal,cache:'no-store',redirect:'error'})
    const payload=await response.json()
    if(!response.ok)throw new Error(payload.error?.message||'Live voice unavailable.')
    return payload
  }
  function flush(){
    for(const source of playing)source.stop()
    playing.clear()
    nextStartTime=0
  }
  function play(data:string){
    if(!audio)return
    const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    if(raw.length<2)return
    const view=new DataView(raw.buffer)
    const buffer=audio.createBuffer(1,Math.floor(raw.length/2),24000)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=view.getInt16(i*2,true)/32768
    const source=audio.createBufferSource()
    source.buffer=buffer
    source.connect(outputMeter ?? audio.destination)
    nextStartTime = Math.max(audio.currentTime + 0.02, nextStartTime)
    source.start(nextStartTime)
    nextStartTime += buffer.duration
    playing.add(source)
    source.onended=()=>{playing.delete(source);if(!playing.size&&ready)options.onState(muted?'Muted':'Listening')}
  }
  function close(){
    if(abort.signal.aborted)return
    abort.abort()
    if(id)void fetch('/api/voice/live-end',{method:'POST',headers:{'Content-Type':'application/json','X-Ayu-Development':'1'},
      body:JSON.stringify({session:id}),keepalive:true}).catch(()=>{})
    ready=false
    clearTimeout(safetyTimer)
    clearTimeout(connectionTimer)
    clearInterval(meterTimer)
    clearTimeout(captureTimer)
    if(fallback)fallback.onaudioprocess=null
    fallback?.disconnect()
    socket?.close()
    micSource?.disconnect()
    node?.disconnect()
    silentOutput?.disconnect()
    stream?.getTracks().forEach(track=>track.stop())
    flush()
    if(audio&&audio.state!=='closed')void audio.close()
  }
  async function screen(text:string,checkEpoch:number){
    if(!text.trim())return false
    try {
      const {message}=await post<{message?:string}>('safety',{session:id,text:text.slice(0,4000),language:options.language})
      if(abort.signal.aborted||checkEpoch!==epoch||!message)return false
      const safe={input:text,output:message,citations:[],safety:message}
      close()
      options.onProgress(empty())
      options.onTurn(safe)
      options.onState('Call ended for safety')
      return true
    } catch { return false }
  }
  async function connect(){
    const credential=await post<Token>('token',{module:options.module,gender:options.gender,consent:options.consent,session:id,resume})
    if(abort.signal.aborted)return
    id=credential.session
    const ws=new WebSocket(endpoint+'?access_token='+encodeURIComponent(credential.token))
    socket=ws
    ws.binaryType='arraybuffer'
    let disconnectReason=''
    connectionTimer=window.setTimeout(()=>{disconnectReason='Gemini setup timed out';ws.close()},15000)
    ws.onerror=()=>{disconnectReason||='Gemini WebSocket transport error'}
    ws.onopen=()=>send({setup:credential.setup})
    const cancelled=new Set<string>()
    ws.onmessage=event=>{
      if(ws!==socket||abort.signal.aborted||finishing)return
      let message:LiveMessage
      try { message=JSON.parse(typeof event.data==='string'?event.data:new TextDecoder().decode(event.data)) } catch {return}
      if(message.setupComplete){clearTimeout(connectionTimer);stopBrowserTts();ready=true;options.onState(muted?'Muted':'Listening')}
      if(message.sessionResumptionUpdate?.resumable&&message.sessionResumptionUpdate.newHandle)resume=message.sessionResumptionUpdate.newHandle
      if(message.goAway){ws.close();return}
      for(const callId of message.toolCallCancellation?.ids??[])cancelled.add(callId)
      for(const call of message.toolCall?.functionCalls??[]){
        const toolEpoch=epoch
        void post<{toolResponse:object;citations:Citation[]}>('tool',{session:id,name:call.name,query:call.args?.query})
          .catch(()=>({toolResponse:{error:'Reference unavailable'},citations:[]}))
          .then(result=>{
            if(abort.signal.aborted||ws!==socket||epoch!==toolEpoch||cancelled.has(call.id))return
            turn.citations=[...new Map([...turn.citations,...result.citations].map(source=>[source.id,source])).values()].slice(0,4)
            send({toolResponse:{functionResponses:[{id:call.id,name:call.name,response:result.toolResponse}]}})
          })
      }
      const content=message.serverContent
      if(!content)return
      if(content.interrupted){flush();clearTimeout(safetyTimer);turn=empty();epoch++;options.onState(muted?'Muted':'Listening')}
      if(content.inputTranscription?.text){
        turn.input+=content.inputTranscription.text
        clearTimeout(safetyTimer)
        const checkEpoch=epoch
        safetyTimer=window.setTimeout(()=>void screen(turn.input,checkEpoch),250)
      }
      if(content.outputTranscription?.text)turn.output+=content.outputTranscription.text
      for(const part of content.modelTurn?.parts??[]){
        const pcm=part.inlineData
        if(pcm?.mimeType?.startsWith('audio/pcm')&&pcm.data){
          options.onState('Speaking')
          play(pcm.data)
        }
      }
      options.onProgress({...turn})
      if(content.turnComplete){
        clearTimeout(safetyTimer)
        const completed=turn
        const completedEpoch=epoch
        turn=empty()
        options.onProgress(turn)
        if(!completed.input.trim()&&!completed.output.trim())return
        const check=screen(completed.input,completedEpoch).then(blocked=>{
          if(!blocked&&!abort.signal.aborted)options.onTurn(completed)
        }).finally(()=>settling.delete(check))
        settling.add(check)
      }
    }
    ws.onclose=event=>{
      clearTimeout(connectionTimer)
      if(ws!==socket||abort.signal.aborted||finishing)return
      ready=false
      flush()
      turn=empty()
      epoch++
      options.onProgress(turn)
      const reason=event.reason && !/https?:|access_token|auth_tokens|api.key|AIza/iu.test(event.reason)
        ? event.reason.replace(/[\p{Cc}]/gu,' ').slice(0,140)
        : disconnectReason || 'Gemini WebSocket closed'
      const issue=reason+' ('+event.code+')'
      if(retries++>=2){close();options.onState(issue+'. Start a new call to try again.');return}
      options.onState('Reconnecting… '+issue)
      void connect().catch(fail)
    }
  }
  function fail(error:unknown){
    if(abort.signal.aborted)return
    close()
    options.onState(error instanceof Error?error.message:'Live voice unavailable.')
  }
  return {
    async start(){
      try {
        audio=new AudioContext()
        outputMeter=audio.createAnalyser()
        outputMeter.connect(audio.destination)
        const samples=new Float32Array(outputMeter.fftSize)
        meterTimer=window.setInterval(()=>{
          outputMeter?.getFloatTimeDomainData(samples)
          options.onOutputLevel?.(playing.size?Math.min(1,Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)*5):0)
        },50)
        await audio.resume()
        const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
        if(abort.signal.aborted){media.getTracks().forEach(track=>track.stop());return}
        stream=media
        stream.getAudioTracks().forEach(track=>{track.enabled=!muted})
        micSource=audio.createMediaStreamSource(stream)
        silentOutput=audio.createGain()
        silentOutput.gain.value=0
        silentOutput.connect(audio.destination)
        const context=audio,source=micSource,output=silentOutput
        function streamPcm(frame:ArrayBuffer){
          if(!ready||muted||!socket||socket.bufferedAmount>64000)return
          const bytes=new Uint8Array(frame)
          const view=new DataView(frame)
          let energy=0
          for(let i=0;i<view.byteLength;i+=2)energy+=(view.getInt16(i,true)/32768)**2
          options.onInputLevel?.(Math.min(1,Math.sqrt(energy/(view.byteLength/2))*8))
          const base64Pcm=btoa(String.fromCharCode(...bytes))
          send({realtimeInput:{mediaChunks:[{mimeType:'audio/pcm;rate=16000',data:base64Pcm}]}})
        }
        function startFallback(){
          if(fallback||abort.signal.aborted)return
          clearTimeout(captureTimer)
          source.disconnect()
          if(node){node.port.onmessage=null;node.disconnect()}
          fallback=context.createScriptProcessor(1024,1,1)
          // Carry the fractional input window across callbacks, including at 44.1 kHz.
          const ratio=context.sampleRate/16000
          let remaining=ratio,sum=0,index=0
          const frame=new ArrayBuffer(640),pcm=new DataView(frame)
          fallback.onaudioprocess=event=>{
            for(const sample of event.inputBuffer.getChannelData(0)){
              let width=1
              while(width>1e-8){
                const used=Math.min(width,remaining)
                sum+=sample*used
                remaining-=used
                width-=used
                if(remaining<1e-8){
                  const value=Math.max(-1,Math.min(1,sum/ratio))
                  pcm.setInt16(index++*2,value*(value<0?32768:32767),true)
                  remaining=ratio
                  sum=0
                  if(index===320){streamPcm(frame);index=0}
                }
              }
            }
          }
          source.connect(fallback).connect(output)
        }
        try{
          await context.audioWorklet.addModule(workletUrl)
          if(abort.signal.aborted)return
          node=new AudioWorkletNode(context,'ayu-pcm-capture',{numberOfInputs:1,numberOfOutputs:1,channelCount:1})
          node.port.onmessage=event=>{clearTimeout(captureTimer);streamPcm(event.data)}
          node.onprocessorerror=()=>{try{startFallback()}catch(error){fail(error)}}
          source.connect(node).connect(output)
          captureTimer=window.setTimeout(()=>{try{startFallback()}catch(error){fail(error)}},800)
        }catch{
          startFallback()
        }
        await connect()
      }catch(error){fail(error)}
    },
    mute(value:boolean){
      muted=value
      stream?.getAudioTracks().forEach(track=>{track.enabled=!value})
      if(value&&ready)send({realtimeInput:{audioStreamEnd:true}})
      options.onState(value?'Muted':ready?'Listening':'Connecting…')
    },
    async finish(){
      finishing=true
      ready=false
      clearTimeout(safetyTimer)
      stream?.getTracks().forEach(track=>track.stop())
      flush()
      await Promise.allSettled(settling)
      close()
    },
    close,
  }
}
