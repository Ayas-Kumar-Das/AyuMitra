// Shows the main landing scene and the controls that open AyuTann or AyuMann chat and voice.
// It passes those actions back to App, which opens the selected assistant.

import { PhoneCall } from 'lucide-react';
import { unlockVoicePlayback } from '../features/speech/playback';

import GlassSurface from '../components/GlassSurface.jsx';
import tannButton from '../assets/ayutann-button.png';
import mannButton from '../assets/ayumann-button.png';
/** Displays the shared landing scene with content and artwork for the selected assistant. */

import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Mars, Venus } from 'lucide-react';
import { MessageCircle } from '../components/animate-ui/icons/message-circle';
import { AudioLines } from '../components/animate-ui/icons/audio-lines';
import { AnimateIcon } from '@animate-ui/react/icons';
import { CleanTooltip } from '../components/CleanTooltip';
import { Link } from 'react-router-dom';
import type { Module, Persona } from '../services/api';
import { avatars, hand, prepareScene } from './sceneArtwork';
import { useScene } from './useScene';
import { usePopoverDismiss } from '../hooks/usePopoverDismiss';

export type AvatarState =
  'idle' | 'listening' | 'thinking' | 'speaking' | 'reassuring' | 'celebrating' | 'paused';
const paths = { tann: '/', mann: '/ayumann' };
const AyuMannActor = lazy(() => import('../features/avatar/AyuMannActor'));

function webglAvailable() {
  // Automated browsers render WebGL in software, which slows every other check on the page;
  // they keep the 2D portrait. Add ?figure3d to the URL to force the 3D figure in a test.
  if (navigator.webdriver && !new URLSearchParams(location.search).has('figure3d')) return false;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function TalkActions({
  onChat,
  onVoice,
  position,
  module,
}: {
  onChat: () => void;
  onVoice?: () => void;
  position: string;
  module: Module;
}) {
  return (
    <div className={'talk-actions direct-talk-actions ' + position} data-motion="actions">
      <CleanTooltip label={'Chat with ' + (module === 'tann' ? 'AyuTann' : 'AyuMann')}>
        <GlassSurface width={44} height={44} borderRadius={22}>
          <AnimateIcon asChild animateOnHover animation="path">
            <button
              className="hero-button icon-action"
              aria-label="Open text chat"
              onClick={onChat}
            >
              <MessageCircle size={21} animateOnHover animation="path" />
            </button>
          </AnimateIcon>
        </GlassSurface>
      </CleanTooltip>
      <GlassSurface width={170} height={48} borderRadius={24}>
        <AnimateIcon asChild animateOnHover animation="path">
          <button
            className="hero-button icon-action"
            aria-label="Tap to Speak"
            data-tooltip-disabled
            disabled={!onVoice}
            onClick={() => {
              unlockVoicePlayback();
              onVoice?.();
            }}
          >
            <AudioLines size={21} animateOnHover animation="path" />
            <span className="ml-2 whitespace-nowrap">Tap to Speak</span>
          </button>
        </AnimateIcon>
      </GlassSurface>
    </div>
  );
}

function AvatarRenderer({
  persona,
  state,
  canSwitch,
  onSwitch,
  onMissing,
}: {
  persona: Persona;
  state: AvatarState;
  canSwitch: boolean;
  /** Called when neither the moving figure nor its still picture can be shown. */
  onMissing: () => void;
  onSwitch: (persona: Persona) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [webgl] = useState(webglAvailable);
  const [figure3d, setFigure3d] = useState<'loading' | 'ready' | 'failed'>('loading');
  const reduced = Boolean(useReducedMotion());
  const [portraitFailed, setPortraitFailed] = useState(false);
  useEffect(() => {
    setFigure3d('loading');
    setPortraitFailed(false);
  }, [persona]);
  const missing = portraitFailed && (!webgl || figure3d === 'failed');
  useEffect(() => {
    if (missing) onMissing();
    // Only the moment it goes missing matters, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);
  const room = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLButtonElement>(null);
  const id = useId();
  const choice = useRef<HTMLButtonElement>(null);
  const other = persona === 'masculine' ? 'feminine' : 'masculine';
  const visible = canSwitch && (opened || hovered);
  usePopoverDismiss(
    visible,
    room,
    () => {
      setOpened(false);
      setHovered(false);
    },
    head,
  );
  useEffect(() => {
    if (opened && canSwitch) choice.current?.focus();
  }, [opened, canSwitch]);

  return (
    <>
      <div
        className="rings-plane grid [place-items:end_center] pointer-events-none"
        data-motion="rings"
      >
        <img
          className="rings"
          data-state={state}
          alt=""
          src={avatars[persona].rings}
          draggable={false}
        />
      </div>
      <div
        className="figure-box avatar-box"
        data-persona={persona}
        data-motion="figure"
        data-figure3d={webgl ? figure3d : 'failed'}
      >
        {webgl && figure3d !== 'failed' && (
          <Suspense fallback={null}>
            <AyuMannActor
              key={persona}
              persona={persona}
              live={state !== 'paused'}
              reducedMotion={reduced}
              onReady={() => setFigure3d('ready')}
              onFail={() => setFigure3d('failed')}
            />
          </Suspense>
        )}
        <img
          className="avatar-portrait"
          onError={() => setPortraitFailed(true)}
          src={avatars[persona].figure}
          alt={
            avatars[persona].label +
            (persona === 'masculine'
              ? ', a smiling man in a blue suit'
              : ', a smiling woman in a dark red suit')
          }
          width={1216}
          height={864}
          draggable={false}
        />
        <div
          className="avatar-controls absolute [inset:0_auto_auto_50%] w-[12.2%] h-[24%] pointer-events-auto"
          ref={room}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setOpened(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !visible) return;
            event.stopPropagation();
            setOpened(false);
            setHovered(false);
            head.current?.focus();
          }}
        >
          <button
            ref={head}
            className="avatar-head absolute [inset:0] w-full min-w-[44px] min-h-[44px] p-0 [background:transparent]"
            data-tooltip-disabled
            aria-label={'Change Ayu appearance. Currently ' + persona}
            aria-controls={id}
            aria-expanded={visible}
            aria-disabled={!canSwitch}
            onClick={() => {
              if (canSwitch) {
                setOpened((value) => !value);
                setHovered(false);
              }
            }}
          />
          <div
            className="avatar-popover absolute bottom-[100%] left-[50%] pb-[.35rem]"
            id={id}
            data-visible={visible}
            inert={!visible}
          >
            {([other] as const).map((value, index) => {
              const ChoiceIcon = value === 'feminine' ? Venus : Mars;
              return (
                <button
                  key={value}
                  ref={index === 0 ? choice : undefined}
                  className="avatar-choice"
                  data-tooltip-disabled
                  aria-label={'Switch to ' + avatars[value].label}
                  aria-pressed={value === persona}
                  onClick={() => {
                    setOpened(false);
                    setHovered(false);
                    head.current?.focus();
                    onSwitch(value);
                  }}
                >
                  <ChoiceIcon size={24} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

export function Hero({
  module,
  persona,
  enabled,
  paused,
  initialEntrance,
  onReady,
  onPersona,
  onChat,
  onVoice,
  demoNotice,
  onTerms,
  onPrivacy,
  onFaq,
  onUrgent,
}: {
  greetingName?: string;
  module: Module;
  persona: Persona;
  enabled: boolean;
  paused: boolean;
  initialEntrance: boolean;
  onReady: () => void;
  onPersona: (value: Persona) => void;
  onChat: (module: Module) => void;
  demoNotice?: boolean;
  onVoice?: (module: Module) => void;
  onPrivacy?: () => void;
  onFaq?: () => void;
  onTerms: () => void;
  onUrgent: () => void;
}) {
  const { stage, scene, phase, movement } = useScene({ module, persona }, enabled, initialEntrance);
  const tann = scene.module === 'tann';
  const canInteract = phase === 'resting';
  const opposite = tann ? 'mann' : 'tann';
  const [assetFailure, setAssetFailure] = useState(false);
  useEffect(() => {
    if (phase === 'resting') onReady();
  }, [phase, onReady]);
  useEffect(() => {
    setAssetFailure(false);
  }, [scene.module, scene.persona]);
  useEffect(() => {
    if (phase !== 'resting') return;
    const warm = () => {
      void prepareScene(opposite, persona);
      if (!tann) void prepareScene('mann', persona === 'masculine' ? 'feminine' : 'masculine');
    };
    const id = window.setTimeout(warm, 260);
    return () => window.clearTimeout(id);
  }, [opposite, persona, phase, tann]);

  const controls = (
    <div className="hero-controls" inert={!canInteract}>
      <div className="other-action" data-motion="actions">
        <GlassSurface width={154} height={44} borderRadius={22}>
          <Link
            className="hero-button relative inline-flex items-center justify-center gap-[.5rem] isolate no-underline text-[clamp(.9rem,_1.37vw,_1.16rem)] whitespace-nowrap"
            to={paths[opposite]}
            onPointerEnter={() => void prepareScene(opposite, persona)}
          >
            <span className="switch-button-art">
              <img
                src={tann ? mannButton : tannButton}
                alt={tann ? 'AyuMann' : 'AyuTann'}
                draggable={false}
              />
            </span>
          </Link>
        </GlassSurface>
      </div>
      <TalkActions
        module={scene.module}
        position="talk-position"
        onChat={() => onChat(scene.module)}
        onVoice={onVoice && (() => onVoice(scene.module))}
      />
    </div>
  );
  return (
    <main
      id="main"
      tabIndex={-1}
      ref={stage}
      className={'hero hero--' + scene.module}
      data-phase={phase}
      data-movement={movement}
      data-paused={paused}
      onErrorCapture={(event) => {
        // The still portrait is only a stand-in: AvatarRenderer reports it when nothing replaces it.
        if ((event.target as Element).classList.contains('avatar-portrait')) return;
        setAssetFailure(true);
      }}
    >
      {demoNotice && (
        <p className="hero-demo-notice" role="status">
          API key not set — running in local demo mode
        </p>
      )}
      {phase === 'waiting' && (
        <div
          className="hero-loader absolute z-2 bottom-[10%] w-full text-center text-[1rem] opacity-0"
          role="status"
        >
          Loading AyuMitra<span>.</span>
        </div>
      )}
      <div className="hero-scene [inset:0]" key={scene.module}>
        <h1
          className="hero-title absolute [inset:0] pointer-events-none leading-[.87] tracking-[-.036em] m-0 text-ayu-ink"
          aria-label={tann ? 'Namaste Mitra!' : "I Listen. I Don't Judge"}
        >
          {!tann && (
            <span className="hero-title-left" data-motion="left">
              I Listen
            </span>
          )}
          <span className="hero-title-right" data-motion="right">
            {tann ? (
              'Mitra!'
            ) : (
              <>
                I Don't <br className="judge-break" />
                Judge
              </>
            )}
          </span>
        </h1>
        {tann ? (
          <div className="figure-box hand-box" data-motion="figure">
            <img
              className="hand"
              data-motion="tilt"
              src={hand}
              width="585"
              height="1600"
              draggable={false}
              alt="An anatomical hand showing vessels, bones and tendons"
            />
          </div>
        ) : (
          <AvatarRenderer
            persona={scene.persona}
            state={paused || !enabled ? 'paused' : 'idle'}
            canSwitch={canInteract}
            onSwitch={onPersona}
            onMissing={() => setAssetFailure(true)}
          />
        )}
        {tann ? (
          <div className="tann-hero-column">
            <span className="hero-title hero-title-left" data-motion="left" aria-hidden="true">
              Namaste
            </span>
            <p className="hero-intro z-2 text-pretty" data-motion="intro">
              Your health deserves more than answers, it deserves understanding. AyuTann is here to
              listen, guide, and empower you with knowledge, because every story deserves care.
            </p>
            {controls}
          </div>
        ) : (
          controls
        )}
        {assetFailure && (
          <p
            className="asset-note absolute z-3 text-center [inset:auto_1rem_4rem] text-ayu-danger"
            role="status"
          >
            Some artwork couldn’t load. Refresh to try again.
          </p>
        )}
      </div>
      <footer className="hero-footer z-2 flex justify-between items-center" role="contentinfo">
        <button className="urgent-help" onClick={onUrgent}>
          <PhoneCall size={15} aria-hidden="true" />
          Urgent help
        </button>
        <div className="legal-links">
          <button onClick={onTerms}>Terms &amp; Conditions</button>
          {onPrivacy && <button onClick={onPrivacy}>Privacy Policy</button>}
          {onFaq && <button onClick={onFaq}>FAQs</button>}
        </div>
      </footer>
    </main>
  );
}
