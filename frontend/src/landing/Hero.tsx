/** Displays the shared landing scene with content and artwork for the selected assistant. */

import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Brain, MessageCircle, Mic, Mars, Venus } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Module, Persona } from '../services/api'
import { avatars, hand, prepareScene } from './sceneArtwork'
import { useScene } from './useScene'
import {usePopoverDismiss} from '../hooks/usePopoverDismiss'

export type AvatarState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'reassuring' | 'celebrating' | 'paused'
const paths = { tann: '/', mann: '/ayumann' }

function TalkActions({ onChat, onVoice, position }: { onChat: () => void; onVoice?: () => void; position: string }) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const chat = useRef<HTMLButtonElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const room=useRef<HTMLDivElement>(null)
  usePopoverDismiss(expanded,room,()=>setExpanded(false),trigger)
  useEffect(() => { if (expanded) chat.current?.focus() }, [expanded])

  return (
    <div ref={room} className={'talk-actions grid ' + position} data-motion="actions" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation()
        setExpanded(false)
        trigger.current?.focus()
      }
    }}>
      <button ref={trigger} className="hero-button min-h-[46px] inline-flex items-center justify-center gap-[.5rem] isolate no-underline text-[clamp(.9rem,_1.37vw,_1.16rem)] whitespace-nowrap talk-trigger w-full" aria-expanded={expanded} aria-controls={id}
        tabIndex={expanded ? -1 : 0} data-hidden={expanded} onClick={() => setExpanded(true)}>Talk with Ayu</button>
      <div className="talk-options flex items-center justify-center gap-[.4rem]" id={id} inert={!expanded} data-open={expanded}>
        <button ref={chat} className="hero-button min-h-[46px] inline-flex items-center justify-center gap-[.5rem] isolate no-underline text-[clamp(.9rem,_1.37vw,_1.16rem)] whitespace-nowrap icon-action" onClick={()=>{setExpanded(false);trigger.current?.focus();onChat()}} aria-label="Open text chat"><MessageCircle size={18} /></button>
        <button className={'hero-button min-h-[46px] inline-flex items-center justify-center gap-[.5rem] isolate no-underline text-[clamp(.9rem,_1.37vw,_1.16rem)] whitespace-nowrap icon-action' + (onVoice ? '' : ' voice-soon')} disabled={!onVoice}
          onClick={()=>{setExpanded(false);trigger.current?.focus();onVoice?.()}} aria-label={onVoice ? 'Open voice chat' : 'Voice chat, coming soon'}><Mic size={17} /></button>
      </div>
      {expanded && !onVoice && <span className="voice-hint absolute top-[calc(100%_+_.3rem)] w-full text-center text-[.75rem] text-ayu-muted">Voice coming soon</span>}
    </div>
  )
}

function AvatarRenderer({ persona, state, canSwitch, onSwitch }: {
  persona: Persona; state: AvatarState; canSwitch: boolean; onSwitch: (persona: Persona) => void
}) {
  const [opened, setOpened] = useState(false)
  const [hovered, setHovered] = useState(false)
  const room = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLButtonElement>(null)
  const id = useId()
  const choice = useRef<HTMLButtonElement>(null)
  const other = persona === 'masculine' ? 'feminine' : 'masculine'
  const visible = canSwitch && (opened || hovered)
  usePopoverDismiss(visible,room,()=>{setOpened(false);setHovered(false)},head)
  useEffect(() => { if (opened && canSwitch) choice.current?.focus() }, [opened, canSwitch])

  return (
    <>
      <div className="rings-plane grid [place-items:end_center] pointer-events-none" data-motion="rings">
        <img className="rings" data-state={state} alt="" src={avatars[persona].rings} draggable={false} />
      </div>
      <div className="figure-box avatar-box" data-persona={persona} data-motion="figure">
        <img src={avatars[persona].figure} alt={avatars[persona].label + ', a faceless silver figure in formalwear'}
          width={persona === 'masculine' ? 715 : 700} height={1500} draggable={false} />
        <div className="avatar-controls absolute [inset:0_auto_auto_50%] w-[36%] h-[24%] pointer-events-auto" ref={room}
          onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
          onPointerLeave={() => setHovered(false)}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpened(false) }}
          onKeyDown={event => {
            if (event.key !== 'Escape' || !visible) return
            event.stopPropagation()
            setOpened(false)
            setHovered(false)
            head.current?.focus()
          }}>
          <button ref={head} className="avatar-head absolute [inset:0] w-full min-w-[44px] min-h-[44px] p-0 [background:transparent]" aria-label={'Change Ayu appearance. Currently ' + persona}
            aria-controls={id} aria-expanded={visible} aria-disabled={!canSwitch}
            onClick={() => { if (canSwitch) { setOpened(value => !value); setHovered(false) } }} />
          <div className="avatar-popover absolute bottom-[100%] left-[50%] pb-[.35rem]" id={id} data-visible={visible} inert={!visible}>
            {([other] as const).map((value,index)=>{
              const ChoiceIcon=value==='feminine'?Venus:Mars
              return <button key={value} ref={index===0?choice:undefined} className="avatar-choice" aria-label={'Switch to '+avatars[value].label} aria-pressed={value===persona}
                onClick={()=>{setOpened(false);setHovered(false);head.current?.focus();onSwitch(value)}}><ChoiceIcon size={20}/></button>
            })}
          </div>
        </div>
      </div>
    </>
  )
}

export function Hero({ greetingName, module, persona, enabled, paused, initialEntrance, onReady, onPersona, onChat, onVoice, onTerms, onPrivacy, onFaq, onUrgent }: {
  greetingName?:string; module: Module; persona: Persona; enabled: boolean; paused: boolean; initialEntrance: boolean; onReady: () => void; onPersona: (value: Persona) => void;
  onChat: (module: Module) => void; onVoice?: (module: Module) => void; onPrivacy?:()=>void;onFaq?:()=>void;onTerms: () => void; onUrgent: () => void
}) {
  const { stage, scene, phase, movement } = useScene({ module, persona }, enabled, initialEntrance)
  const tann = scene.module === 'tann'
  const canInteract = phase === 'resting'
  const opposite = tann ? 'mann' : 'tann'
  const [assetFailure, setAssetFailure] = useState(false)
  useEffect(() => { if (phase === 'resting') onReady() }, [phase, onReady])
  useEffect(() => { setAssetFailure(false) }, [scene.module, scene.persona])
  useEffect(() => {
    if (phase !== 'resting') return
    const warm = () => { void prepareScene(opposite, persona); if (!tann) void prepareScene('mann', persona === 'masculine' ? 'feminine' : 'masculine') }
    const id = window.setTimeout(warm, 260)
    return () => window.clearTimeout(id)
  }, [opposite, persona, phase, tann])

  return (
    <main id="main" tabIndex={-1} ref={stage} className={'hero hero--' + scene.module}
      data-phase={phase} data-movement={movement} data-paused={paused} onErrorCapture={() => setAssetFailure(true)}>
      {phase === 'waiting' && <div className="hero-loader absolute z-2 bottom-[10%] w-full text-center text-[1rem] opacity-0" role="status">Loading AyuMitra<span>.</span></div>}
      <div className="hero-scene [inset:0]" key={scene.module}>
        <h1 className="hero-title absolute [inset:0] pointer-events-none leading-[.87] tracking-[-.036em] m-0 text-ayu-ink" aria-label={tann ? 'Namaste Mitra!' : "I Listen. I Don't Judge"}>
          <span className="hero-title-left" data-motion="left">{tann ? 'Namaste' : 'I Listen'}</span>
          <span className="hero-title-right" data-motion="right">{tann ? 'Mitra!' : <>I Don't <br className="judge-break" />Judge</>}</span>
        </h1>
        {tann
          ? <div className="figure-box hand-box" data-motion="figure"><img className="hand"
            data-motion="tilt" src={hand} width="585" height="1600" draggable={false}
            alt="An anatomical hand showing vessels, bones and tendons" /></div>
          : <AvatarRenderer persona={scene.persona} state={paused || !enabled ? 'paused' : 'idle'} canSwitch={canInteract} onSwitch={onPersona} />}
        {tann && <p className="hero-intro z-2 text-pretty" data-motion="intro">{greetingName && <span>Namaste, {greetingName}! </span>}Your health deserves more than answers, it deserves understanding. AyuTann is here to listen, guide, and empower you with knowledge, because every story deserves care.</p>}
        {!tann && <p className="sr-only">AyuMann is a companion for conversations about emotions and everyday life.</p>}
        <div className="hero-controls" inert={!canInteract}>
          <div className="other-action" data-motion="actions">
            <Link className="hero-button relative min-h-[46px] inline-flex items-center justify-center gap-[.5rem] isolate no-underline text-[clamp(.9rem,_1.37vw,_1.16rem)] whitespace-nowrap" to={paths[opposite]} onPointerEnter={() => void prepareScene(opposite, persona)}>
              {!tann&&greetingName&&<span className="hero-personal-greeting" title={greetingName}>Hey, {greetingName}.</span>}{tann ? 'AyuMann' : 'AyuTann'}{tann?<Brain size={19} aria-hidden="true"/>:<ArrowRight className="mobile-arrow" size={14} />}
            </Link>
          </div>
          <TalkActions position="talk-position" onChat={() => onChat(scene.module)} onVoice={onVoice && (() => onVoice(scene.module))} />
        </div>
        {assetFailure && <p className="asset-note absolute z-3 text-center [inset:auto_1rem_4rem] text-ayu-danger" role="status">Some artwork couldn’t load. Refresh to try again.</p>}
      </div>
      <footer className="hero-footer z-2 flex justify-between items-center" role="contentinfo">
        <button onClick={onUrgent}>Urgent help</button>
        <div className="legal-links"><button onClick={onTerms}>Terms &amp; Conditions</button>{onPrivacy&&<button onClick={onPrivacy}>Privacy Policy</button>}{onFaq&&<button onClick={onFaq}>FAQs</button>}</div>
      </footer>
    </main>
  )
}
