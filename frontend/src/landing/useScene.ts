// Manages timing and readiness when switching between assistant scenes.

import { useLayoutEffect, useRef, useState } from 'react';
import type { Module, Persona } from '../services/api';
import { prepareScene } from './sceneArtwork';

interface Scene {
  module: Module;
  persona: Persona;
}
type Movement = 'intro' | 'module' | 'persona';
type Phase = 'waiting' | 'entering' | 'resting' | 'exiting';

const OUT = 'cubic-bezier(0.22, 0.48, 0.32, 1)';
const IN = 'cubic-bezier(0.45, 0.04, 0.75, 0.38)';
const TURN = 'cubic-bezier(0.55, 0.12, 0.34, 0.93)';
const PHONE_TIMING_SCALE = 0.86;
// Intro: art leads, headings follow, navigation resolves, then actions.
// Module: clear the previous scene, lift the replacement, settle its rings and headings.
// Appearance: lower the figure as the rings turn edge-on, then open the new rings with the new figure.
const TIMING = {
  intro: {
    figure: [0, 2010],
    tilt: [640, 1270],
    rings: [440, 1690],
    left: [920, 1240],
    right: [1240, 1240],
    brand: [1530, 1080],
    nav: [1740, 1090],
    intro: [1990, 1060],
    actions: [2240, 960],
  },
  moduleIn: {
    figure: [0, 1190],
    tilt: [270, 880],
    rings: [170, 1060],
    left: [620, 760],
    right: [460, 760],
    actions: [760, 760],
  },
  moduleOut: {
    figure: [180, 700],
    tilt: [0, 560],
    rings: [110, 660],
    left: [0, 320],
    right: [120, 530],
    actions: [0, 420],
  },
  personaIn: { figure: [0, 920], rings: [0, 840] },
  personaOut: { figure: [0, 660], rings: [0, 660] },
} as const;

function same(a: Scene, b: Scene) {
  return a.module === b.module && (a.module === 'tann' || a.persona === b.persona);
}

export function useScene(requested: Scene, enabled: boolean, initialEntrance: boolean) {
  const shouldPlayIntro = useRef(initialEntrance);
  const desired = useRef(requested);
  const destination = useRef(requested);
  const movement = useRef<Movement>('intro');
  const stage = useRef<HTMLElement>(null);
  const [scene, setScene] = useState(requested);
  const [phase, setPhase] = useState<Phase>('waiting');

  useLayoutEffect(() => {
    desired.current = requested;
    if (phase === 'resting' && !same(scene, requested)) {
      destination.current = requested;
      movement.current = scene.module === requested.module ? 'persona' : 'module';
      setPhase('exiting');
    }
  }, [requested.module, requested.persona, phase, scene]);

  useLayoutEffect(() => {
    if (phase === 'resting' || !stage.current) return;
    const animations: Animation[] = [];
    const node = stage.current;
    let current = true;
    const timingScale = matchMedia('(max-width: 760px)').matches ? PHONE_TIMING_SCALE : 1;

    function animate(
      target: string,
      from: Keyframe,
      to: Keyframe,
      time: readonly [number, number],
      easing = OUT,
    ) {
      const targets = node.querySelectorAll<HTMLElement>(
        '[data-motion="' + target + '"]',
      );
      for (const element of targets) {
        if (!element.animate) continue;
        animations.push(
          element.animate([from, to], {
            delay: time[0] * timingScale,
            duration: time[1] * timingScale,
            easing,
            fill: 'both',
          }),
        );
      }
    }

    async function run() {
      if (phase === 'waiting') {
        await prepareScene(scene.module, scene.persona);
        if (current)
          setPhase(enabled && shouldPlayIntro.current ? 'entering' : 'resting');
        return;
      }

      const entering = phase === 'entering';
      const kind = movement.current;
      if (enabled) {
        const shift = (
          part: string,
          x: string,
          y: string,
          time: readonly [number, number],
          fade = true,
        ) => {
          const away = {
            transform: 'translate3d(' + x + ', ' + y + ', 0)',
            opacity: fade ? 0 : 1,
          };
          const home = { transform: 'translate3d(0, 0, 0)', opacity: 1 };
          animate(
            part,
            entering ? away : home,
            entering ? home : away,
            time,
            entering ? OUT : IN,
          );
        };
        const rotateRings = (
          angle: string,
          time: readonly [number, number],
          axis = 'X',
        ) => {
          const away = {
            transform: 'perspective(1000px) rotate' + axis + '(' + angle + ')',
            opacity: 0,
          };
          const home = {
            transform: 'perspective(1000px) rotate' + axis + '(0deg)',
            opacity: 1,
          };
          animate(
            'rings',
            entering ? away : home,
            entering ? home : away,
            time,
            axis === 'Y' ? TURN : entering ? OUT : IN,
          );
        };
        const tilt = (time: readonly [number, number]) => {
          // The resting offset suits the tilted wrist; while upright the hand moves to the
          // screen centre so it rises and falls in the middle, clear of the headline.
          const straight = {
            transform: 'scale(1.12) rotate(0deg)',
            translate: 'var(--hand-straight-shift)',
          };
          const rest = {
            transform: 'scale(1.12) rotate(var(--hand-angle))',
            translate: 'var(--hand-rest-shift)',
          };
          animate(
            'tilt',
            entering ? straight : rest,
            entering ? rest : straight,
            time,
            TURN,
          );
        };

        if (kind === 'persona') {
          const t = entering ? TIMING.personaIn : TIMING.personaOut;
          shift('figure', '0', entering ? '105%' : '72%', t.figure, false);
          rotateRings(entering ? '87deg' : '-87deg', t.rings, 'Y');
        } else if (kind === 'intro') {
          const t = TIMING.intro;
          shift('figure', '0', '105%', t.figure, false);
          tilt(t.tilt);
          rotateRings('-74deg', t.rings);
          shift(
            'left',
            scene.module === 'tann' ? '0' : '-24%',
            scene.module === 'tann' ? '-42%' : '0',
            t.left,
          );
          shift('right', '26%', '0', t.right);
          shift('intro', '0', '28px', t.intro);
          shift('actions', '0', '24px', t.actions);
          // The persistent header is mounted outside the scene.
          for (const [part, x, time] of [
            ['brand', '-22px', t.brand],
            ['nav', '22px', t.nav],
          ] as const) {
            for (const element of document.querySelectorAll(
              '[data-header-motion="' + part + '"]',
            )) {
              if (!element.animate) continue;
              animations.push(
                element.animate(
                  [
                    { opacity: 0, transform: 'translateX(' + x + ')' },
                    { opacity: 1, transform: 'translateX(0)' },
                  ],
                  {
                    delay: time[0] * timingScale,
                    duration: time[1] * timingScale,
                    easing: OUT,
                    fill: 'both',
                  },
                ),
              );
            }
          }
        } else {
          const t = entering ? TIMING.moduleIn : TIMING.moduleOut;
          shift('figure', '0', '105%', t.figure, false);
          tilt(t.tilt);
          rotateRings(entering ? '-72deg' : '45deg', t.rings);
          shift(
            'left',
            scene.module === 'tann' ? '0' : '-14%',
            scene.module === 'tann' ? '-45%' : '0',
            t.left,
          );
          shift(
            'right',
            scene.module === 'mann' || entering ? '18%' : '0',
            scene.module === 'tann' && !entering ? '45%' : '0',
            t.right,
          );
          shift('intro', '0', '20px', t.actions);
          shift('actions', '0', '18px', t.actions);
        }
      }

      const next = destination.current;
      await Promise.all([
        ...animations.map((animation) => animation.finished.catch(() => {})),
        !entering && prepareScene(next.module, next.persona),
      ]);
      if (!current) return;
      if (entering) setPhase('resting');
      else {
        setScene(enabled ? next : desired.current);
        setPhase(enabled ? 'entering' : 'resting');
      }
    }

    void run();
    return () => {
      current = false;
      animations.forEach((animation) => animation.cancel());
    };
  }, [phase, scene, enabled]);

  return { stage, scene, phase, movement: movement.current };
}
