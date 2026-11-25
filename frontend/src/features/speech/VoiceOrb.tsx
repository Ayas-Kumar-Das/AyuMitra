/** Maps the existing conversation and audio signals to the passive orb-ui bars theme. */
import { Orb, type OrbState } from 'orb-ui'

export function VoiceOrb({state,volume}:{state:OrbState;volume:number}) {
  return <div className="voice-bars-orb" data-state={state} aria-hidden="true">
    <Orb theme="bars" size={224} interactive={false} signal={{
      state,
      inputVolume: state==='listening'?volume:0,
      outputVolume: state==='speaking'?volume:0,
    }} style={{'--orb-ui-size':'min(224px, 48vw, 30dvh)'}}/>
  </div>
}
