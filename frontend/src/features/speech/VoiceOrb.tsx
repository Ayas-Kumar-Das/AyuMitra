/** Draws six local pill bars on animation frames without mounting an external visualizer.
 * Input is microphone amplitude or playback cadence. Drawing never updates React state.
 */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
export type VoiceState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error'
export function VoiceOrb({state,volume}:{state:VoiceState;volume:number}) {
  const bars=useRef<Array<SVGRectElement|null>>([])
  const latest=useRef({state,volume})
  latest.current={state,volume}
  const reduced=useReducedMotion() || Boolean(document.querySelector('[data-motion-off="true"]'))
  useEffect(()=>{
    let frame=0,previous=0,phase=0,level=0
    const draw=(time:number)=>{
      const delta=previous?Math.min(.05,(time-previous)/1000):0
      previous=time
      const signal=latest.current
      phase+=delta*(signal.state==='thinking'?.7:signal.state==='speaking'?4:1.5)
      const target=Number.isFinite(signal.volume)?Math.max(0,Math.min(1,signal.volume)):0
      level+=(target-level)*(1-Math.exp(-delta*12))
      for(let i=0;i<bars.current.length;i++){
        const bar=bars.current[i];if(!bar)continue
        const profile=[.55,.8,1,1,.8,.55][i]
        const wave=(1+Math.sin(phase-i*.85))/2
        const intensity=signal.state==='thinking'?.25+.45*wave:signal.state==='speaking'?level*(.6+.4*wave):signal.state==='listening'?Math.max(level,.05)*(.6+.4*wave):.08+.04*wave
        const height=reduced?14+12*profile:14+96*intensity*profile
        bar.setAttribute('height',String(height))
        bar.setAttribute('y',String(112-height/2))
        bar.setAttribute('opacity',signal.state==='idle'?'.65':'1')
      }
      if(!reduced)frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return()=>cancelAnimationFrame(frame)
  },[reduced,state])
  return <div className="voice-bars-orb" data-state={state} aria-hidden="true">
    <svg viewBox="0 0 224 224" width="224" height="224" fill="none">
      {Array.from({length:6},(_,i)=><rect key={i} ref={node=>{bars.current[i]=node}} x={45+i*24} y="100" width="14" height="24" rx="7" fill="#02456d"/>)}
    </svg>
  </div>
}
