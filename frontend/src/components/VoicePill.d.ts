/** Props for the locally adapted React Bits dictation control. */
import type {ReactElement} from 'react'
export default function VoicePill(props:{
  accentColor:string;iconColor:string;background:string;size:number;shape:'pill';
  reactive:'live';showTime:boolean;waveform:boolean;disabled:boolean;ariaLabel:string;
  level:number;stopSignal:number;className?:string;shortcut?:string;
  onStart:()=>void;onPause:(paused:boolean)=>void;onStop:(event:{reason:string})=>void;
}):ReactElement
