// Renders the rigged AyuMann figure on the landing page with Three.js. Skeletal clips come from
// the GLB; voice activity, loudness and reply gestures arrive through avatar-signal.

/** Draws the 3D AyuMann figure on a transparent canvas and reports when its first frame is ready. */
import { useEffect, useRef } from 'react';
import {
  AnimationAction,
  AnimationMixer,
  BackSide,
  Bone,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  LoopOnce,
  LoopRepeat,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { Persona } from '../../services/api';
import { avatarSignal, type AvatarActivity, type AvatarGesture } from './avatar-signal';

/** Vertical span of the model (metres) that fills the canvas height. It is the 2D portrait's crop
 * (top of the head to mid-thigh) measured in head widths, so the figure lands exactly on the portrait. */
const framing: Record<Persona, { top: number; bottom: number; glow: string; silver: number }> = {
  masculine: { top: 1.8244, bottom: 0.6627, glow: '#9cc4ff', silver: 1 },
  feminine: { top: 1.8696, bottom: 0.6682, glow: '#ffb3bd', silver: 1 },
};

/** A photo-studio box for the silver to reflect, like the 2D portraits: bright ceiling softbox and
 * front, darker side walls and floor (the dark edges on the head), and two tall strip lights that
 * draw the vertical highlights on the cheeks. */
function studioScene() {
  const studio = new Scene();
  const wall = (hex: string, scale = 1) => {
    const color = new Color(hex).multiplyScalar(scale);
    return new MeshBasicMaterial({ color, side: BackSide });
  };
  // BoxGeometry faces: +x, -x, +y (ceiling), -y (floor), +z (front, behind the camera), -z.
  const room = new Mesh(new BoxGeometry(20, 12, 20), [
    wall('#cfcfd4'),
    wall('#cfcfd4'),
    wall('#ffffff', 1.5),
    wall('#b0b0b6'),
    wall('#ffffff', 1.1),
    wall('#d8d8dc'),
  ]);
  room.position.y = 3;
  studio.add(room);
  const panel = (w: number, h: number, scale: number, x: number, y: number, z: number) => {
    const light = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(scale), side: DoubleSide }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 1.6, 0);
    studio.add(light);
  };
  panel(6, 3, 3, 0, 7, 4);
  panel(0.8, 6, 2.2, -4, 2.5, 3);
  panel(0.8, 6, 2.2, 4, 2.5, 3);
  return studio;
}

function disposeScene(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) material.dispose();
  });
}
const gestureClip: Record<AvatarGesture, string | null> = {
  explain: 'Explain',
  reassure: 'Reassure',
  open: 'Open',
  greet: 'Greet',
  calm: 'Calm',
  think: 'Think',
  nod: null,
};
const baseClip: Record<AvatarActivity, string> = {
  idle: 'Idle',
  connecting: 'Idle',
  listening: 'Listen',
  thinking: 'Think',
  speaking: 'Idle',
};

const axisX = new Vector3(1, 0, 0);
const axisY = new Vector3(0, 1, 0);
const axisZ = new Vector3(0, 0, 1);
const scratch = new Quaternion();
/** Offsets applied on top of the clip pose this frame. The mixer skips bones whose clip value
 * did not change, so each offset is undone before the next mixer update instead of stacking. */
const applied: Array<[Bone, Quaternion]> = [];
function nudge(bone: Bone | undefined, x: number, y = 0, z = 0) {
  if (!bone || (!x && !y && !z)) return;
  const offset = new Quaternion().setFromAxisAngle(axisY, y);
  offset.multiply(scratch.setFromAxisAngle(axisX, x));
  offset.multiply(scratch.setFromAxisAngle(axisZ, z));
  bone.quaternion.multiply(offset);
  applied.push([bone, offset]);
}
function undoNudges() {
  for (let index = applied.length - 1; index >= 0; index--) {
    const [bone, offset] = applied[index];
    bone.quaternion.multiply(offset.invert());
  }
  applied.length = 0;
}

export default function AyuMannActor({
  persona,
  live,
  reducedMotion,
  onReady,
  onFail,
}: {
  persona: Persona;
  /** False while the page is hidden behind another dialog or the tab is in the background. */
  live: boolean;
  reducedMotion: boolean;
  onReady: () => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const liveRef = useRef(live);
  const reducedRef = useRef(reducedMotion);
  const callbacks = useRef({ onReady, onFail });
  useEffect(() => {
    liveRef.current = live;
    reducedRef.current = reducedMotion;
    callbacks.current = { onReady, onFail };
  });

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      callbacks.current.onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = SRGBColorSpace;
    // No tone mapping: the textures carry colours sampled from the 2D portrait, and any tone curve
    // shifts the dark navy and maroon suits away from them.
    renderer.toneMapping = NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    element.appendChild(renderer.domElement);
    const lost = (event: Event) => {
      event.preventDefault();
      callbacks.current.onFail();
    };
    renderer.domElement.addEventListener('webglcontextlost', lost);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const studio = studioScene();
    const environment = pmrem.fromScene(studio, 0.02).texture;
    disposeScene(studio);
    scene.environment = environment;
    // The clothing is unlit (the portrait's shading is in its texture); these lights and the
    // studio reflections only shape the polished silver head and hands.
    const key = new DirectionalLight('#ffffff', 1.2);
    key.position.set(1.6, 3, 3);
    const rim = new DirectionalLight('#ffffff', 0.6);
    rim.position.set(-2, 2.5, -2);
    scene.add(key, rim);

    const frame = framing[persona];
    const camera = new PerspectiveCamera(16, 1, 0.1, 50);
    const resize = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const span = frame.top - frame.bottom;
      const distance = span / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2));
      camera.position.set(0, (frame.top + frame.bottom) / 2, distance);
      camera.lookAt(0, (frame.top + frame.bottom) / 2, 0);
      camera.updateProjectionMatrix();
      draw();
    };
    const observer = new ResizeObserver(resize);

    let mixer: AnimationMixer | undefined;
    const actions = new Map<string, AnimationAction>();
    const bones = new Map<string, Bone>();
    let headMaterial: MeshStandardMaterial | undefined;
    const glow = new Color(frame.glow);
    let base: AnimationAction | undefined;
    let oneShot: AnimationAction | undefined;
    let pending: AvatarGesture | null = null;
    let calmHold = false;
    let lastGestureId = avatarSignal.get().gesture?.id ?? 0;
    let lastActivity: AvatarActivity = avatarSignal.get().activity;
    let lastVoice = avatarSignal.get().voice;
    let speakingSince = 0;
    let nextBeat = 0;
    let level = 0;
    let loudSince = -1;
    let nod = -1;
    let elapsed = 0;
    let pointerX = 0;
    let pointerY = 0;
    let lookX = 0;
    let lookY = 0;

    const draw = () => {
      if (!disposed) renderer.render(scene, camera);
    };
    const fadeTo = (name: string) => {
      const next = actions.get(name);
      if (!next) return;
      if (next === base) {
        if (!oneShot && base.getEffectiveWeight() < 1) {
          base.enabled = true;
          base.fadeIn(0.4);
        }
        return;
      }
      if (oneShot) {
        // Wait for the gesture to finish; it hands back to the new base loop. A zero weight here
        // would stick (fadeIn scales the weight), leaving the bones in the arms-out bind pose.
        base?.stop();
        next.reset().setLoop(LoopRepeat, Infinity).setEffectiveWeight(1);
      } else {
        next.reset().setLoop(LoopRepeat, Infinity).setEffectiveWeight(1).fadeIn(0.45).play();
        base?.fadeOut(0.45);
      }
      base = next;
    };
    const play = (gesture: AvatarGesture) => {
      if (gesture === 'nod') {
        nod = 0;
        return;
      }
      const name = gestureClip[gesture];
      if (!name) return;
      if (gesture === 'calm' || gesture === 'think') {
        calmHold = gesture === 'calm';
        fadeTo(name);
        return;
      }
      const action = actions.get(name);
      if (!action || calmHold) return;
      // The gesture replaces the base loop while it plays, so the two poses are not averaged.
      oneShot?.fadeOut(0.25);
      base?.fadeOut(0.35);
      action.reset().setLoop(LoopOnce, 1).setEffectiveWeight(1).fadeIn(0.35).play();
      action.clampWhenFinished = true;
      oneShot = action;
    };
    const settle = () => {
      const { activity } = avatarSignal.get();
      fadeTo(calmHold ? 'Calm' : baseClip[activity]);
    };

    const onSignal = () => {
      const state = avatarSignal.get();
      if (state.voice !== lastVoice) {
        lastVoice = state.voice;
        calmHold = false;
        if (state.voice && !reducedRef.current) play('greet');
      }
      if (state.gesture && state.gesture.id !== lastGestureId) {
        lastGestureId = state.gesture.id;
        if (state.gesture.name === 'calm') play('calm');
        else pending = state.gesture.name;
        if (state.activity === 'speaking' && pending) {
          play(pending);
          pending = null;
        }
      }
      if (state.activity !== lastActivity) {
        const was = lastActivity;
        lastActivity = state.activity;
        if (state.activity === 'listening' && was === 'speaking') calmHold = false;
        if (state.activity === 'speaking') {
          speakingSince = elapsed;
          nextBeat = elapsed + 5 + Math.random() * 3;
          if (pending) play(pending);
          pending = null;
        }
        settle();
      }
    };
    const unsubscribe = avatarSignal.subscribe(onSignal);
    const onPointer = (event: PointerEvent) => {
      pointerX = (event.clientX / window.innerWidth) * 2 - 1;
      pointerY = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const draco = new DRACOLoader().setDecoderPath('/draco/');
    const loader = new GLTFLoader().setDRACOLoader(draco);
    const url = '/models/ayumann-' + (persona === 'masculine' ? 'male' : 'female') + '.glb';
    loader.load(
      url,
      (gltf) => {
        if (disposed) return;
        const model: Object3D = gltf.scene;
        model.traverse((object) => {
          if (object instanceof Bone) bones.set(object.name, object);
          if (object instanceof Mesh) {
            object.frustumCulled = false;
            const list = Array.isArray(object.material) ? object.material : [object.material];
            const materials = list.map((material) => {
              if (!(material instanceof MeshStandardMaterial)) return material;
              if (material.name === 'Chrome' || material.name === 'Head') return material;
              // Clothing texture is the 2D portrait projected onto the body, shading included.
              const flat = new MeshBasicMaterial({ name: material.name, map: material.map });
              material.dispose();
              return flat;
            });
            object.material = Array.isArray(object.material) ? materials : materials[0];
            for (const material of materials) {
              if (!(material instanceof MeshStandardMaterial)) continue;
              material.envMapIntensity = frame.silver;
              if (material.name === 'Head') {
                headMaterial = material;
                material.emissive = glow.clone();
                material.emissiveIntensity = 0;
              }
            }
          }
        });
        scene.add(model);
        mixer = new AnimationMixer(model);
        for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
        mixer.addEventListener('finished', (event) => {
          if (event.action === oneShot) {
            oneShot.fadeOut(0.4);
            oneShot = undefined;
            if (base) {
              base.enabled = true;
              base.play().fadeIn(0.4);
            }
          }
        });
        base = actions.get('Idle');
        base?.play();
        mixer.update(0);
        observer.observe(element);
        resize();
        onSignal();
        requestAnimationFrame(() => {
          if (!disposed) callbacks.current.onReady();
        });
      },
      undefined,
      () => {
        if (!disposed) callbacks.current.onFail();
      },
    );

    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!mixer || !liveRef.current || document.hidden) return;
      if (reducedRef.current) {
        draw();
        return;
      }
      elapsed += delta;
      const { activity } = avatarSignal.get();
      const target =
        activity === 'speaking' || activity === 'listening' ? avatarSignal.volume() : 0;
      level += (target - level) * Math.min(1, delta * (target > level ? 18 : 6));

      // Nod after the person pauses: loud for a moment, then quiet.
      if (activity === 'listening') {
        if (level > 0.12 && loudSince < 0) loudSince = elapsed;
        if (level < 0.04 && loudSince >= 0) {
          if (elapsed - loudSince > 0.6 && nod < 0) nod = 0;
          loudSince = -1;
        }
      } else loudSince = -1;
      // Occasional supporting gesture during a long spoken reply.
      if (activity === 'speaking' && !calmHold && !oneShot && elapsed > nextBeat && level > 0.08) {
        play(elapsed - speakingSince > 12 ? 'open' : 'explain');
        nextBeat = elapsed + 7 + Math.random() * 4;
      }

      undoNudges();
      mixer.update(delta);

      // Additive layer on top of the clip pose.
      lookX += (pointerX * 0.1 - lookX) * Math.min(1, delta * 2);
      lookY += (pointerY * 0.05 - lookY) * Math.min(1, delta * 2);
      const head = bones.get('head');
      const neck = bones.get('neck');
      let nodAngle = 0;
      if (nod >= 0) {
        nod += delta;
        nodAngle = Math.sin(Math.min(1, nod / 0.9) * Math.PI * 2) * 0.09 * (1 - nod / 0.9);
        if (nod > 0.9) nod = -1;
      }
      const talk = activity === 'speaking' ? level : 0;
      nudge(neck, nodAngle + talk * 0.05 * Math.sin(elapsed * 7.3));
      nudge(
        head,
        lookY + talk * 0.03 * Math.sin(elapsed * 5.1),
        lookX + talk * 0.04 * Math.sin(elapsed * 2.3),
      );
      nudge(bones.get('chest'), 0, talk * 0.02 * Math.sin(elapsed * 1.7));
      if (!oneShot && !calmHold && activity === 'speaking') {
        nudge(bones.get('lowerArmR'), talk * 0.18 * (0.6 + 0.4 * Math.sin(elapsed * 3.1)));
        nudge(bones.get('lowerArmL'), talk * 0.1 * (0.6 + 0.4 * Math.sin(elapsed * 2.6 + 1)));
      }

      if (headMaterial) {
        const pulse = activity === 'thinking' ? 0.12 + 0.08 * Math.sin(elapsed * 3) : 0;
        const intensity = activity === 'speaking' ? 0.08 + level * 1.4 : pulse;
        headMaterial.emissiveIntensity +=
          (intensity - headMaterial.emissiveIntensity) * Math.min(1, delta * 12);
      }
      draw();
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      applied.length = 0;
      unsubscribe();
      observer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      mixer?.stopAllAction();
      scene.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value && typeof value === 'object' && 'isTexture' in value)
                (value as unknown as { dispose: () => void }).dispose();
            }
            material.dispose();
          }
        }
      });
      environment.dispose();
      pmrem.dispose();
      draco.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [persona]);

  return <div ref={host} className="avatar-stage-3d" />;
}
