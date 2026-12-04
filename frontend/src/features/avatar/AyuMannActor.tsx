// Renders the rigged AyuMann figure on the landing page with Three.js. Skeletal clips come from
// the GLB; voice activity, loudness and reply gestures arrive through avatar-signal.

/** Draws the 3D AyuMann figure on a transparent canvas and reports when its first frame is ready. */
import { useEffect, useRef } from 'react';
import {
  AnimationAction,
  AnimationMixer,
  Bone,
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  DirectionalLight,
  EquirectangularReflectionMapping,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  OrthographicCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  SkinnedMesh,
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
// The portrait's whole frame in model metres, as printed by project_bake.py ("ORTHO"). An
// orthographic camera over exactly this frame puts every visible surface of the resting figure on
// its own portrait pixel: the 3D head, clothing and body overlay the 2D artwork one to one.
const framing: Record<
  Persona,
  { top: number; centreX: number; width: number; height: number; silver: number }
> = {
  masculine: { top: 1.82434, centreX: 0.00116, width: 0.55117, height: 1.1563, silver: 1.3 },
  feminine: { top: 1.86954, centreX: -0.00381, width: 0.53293, height: 1.142, silver: 1.3 },
};

/** The silver's surroundings, painted as a soft panorama so the polished head and hands look like
 * the portraits' glass-silver: a light room, a soft dark band behind the figure that rims its
 * edges, a rounded window up and to the left, and two tall soft strips that edge the cheeks.
 * Columns run around the figure: 0.75 faces the camera, 0.25 is behind, 1.0 is to its right. */
function studioPanorama() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#fbfbfd');
  sky.addColorStop(0.45, '#eeeff2');
  sky.addColorStop(0.62, '#dfe0e5');
  sky.addColorStop(1, '#e6e7eb');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  g.filter = 'blur(28px)';
  g.fillStyle = '#3c3e44';
  g.fillRect(150, 170, 210, 190);
  g.filter = 'blur(10px)';
  g.fillStyle = '#ffffff';
  for (const x of [790, 862]) g.fillRect(x, 120, 58, 96);
  g.fillRect(612, 90, 26, 320);
  g.fillRect(944, 90, 22, 320);
  g.filter = 'none';
  return canvas;
}

/** Clip pool per reply gesture. The GLB holds variants as '<Pool>' and '<Pool>.<variant>'
 * (hand-keyed and per-figure Mixamo clips, see work/3d-sources/rigged/gestures.py); one is picked
 * at random, never the same twice in a row. Calm and Think are loops that replace the base pose. */
const gesturePool: Record<AvatarGesture, string> = {
  explain: 'Explain',
  reassure: 'Reassure',
  open: 'Open',
  greet: 'Greet',
  calm: 'Calm',
  think: 'Think',
  nod: 'Nod',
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
    // Twice the screen's resolution (capped): the portrait textures are then drawn near 1:1 and the
    // browser shrinks the canvas the same way it shrinks the 2D <img>, so edges are equally crisp.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio * 2, 3));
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
    const panorama = studioPanorama();
    const environment = panorama
      ? pmrem.fromEquirectangular(
          Object.assign(new CanvasTexture(panorama), {
            mapping: EquirectangularReflectionMapping,
            colorSpace: SRGBColorSpace,
          }),
        ).texture
      : null;
    scene.environment = environment;
    // The clothing is unlit (the portrait's shading is in its texture); these lights and the
    // studio reflections only shape the polished silver head and hands.
    const key = new DirectionalLight('#ffffff', 1.2);
    key.position.set(1.6, 3, 3);
    const rim = new DirectionalLight('#ffffff', 0.6);
    rim.position.set(-2, 2.5, -2);
    scene.add(key, rim);

    const frame = framing[persona];
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    camera.position.set(0, 0, 10);
    const resize = () => {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) return;
      renderer.setSize(box.width, box.height, false);
      // Map the portrait image's on-page rectangle to its frame in metres, then extend that
      // mapping over the wider canvas, so the figure lands exactly where the 2D portrait is drawn.
      const portrait = element.parentElement?.querySelector('.avatar-portrait');
      const shown = portrait?.getBoundingClientRect();
      const image = shown && shown.width && shown.height ? shown : box;
      const perPixel = frame.height / image.height;
      const left = frame.centreX - frame.width / 2 + (box.left - image.left) * perPixel;
      const top = frame.top - (box.top - image.top) * perPixel;
      camera.left = left;
      camera.right = left + box.width * perPixel;
      camera.top = top;
      camera.bottom = top - box.height * perPixel;
      camera.updateProjectionMatrix();
      draw();
    };
    const observer = new ResizeObserver(resize);

    let mixer: AnimationMixer | undefined;
    const actions = new Map<string, AnimationAction>();
    const bones = new Map<string, Bone>();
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
    let nodSize = 0.09;
    let nextListenNod = 0;
    const lastVariant = new Map<string, string>();
    let elapsed = 0;
    let pointerX = 0;
    let pointerY = 0;
    let lookX = 0;
    let lookY = 0;

    // The outline cut (alpha test on clothing and hands) is exact only in the resting pose for the
    // arms: once a gesture or another loop moves them, their cut parts would show as holes, so it is
    // lifted there. The GLB's vertex colour is each vertex's arm share; head, torso and legs keep
    // their fitted shape and their cut in every pose.
    const restCut = { value: 1 };
    const cutClothing = (material: MeshBasicMaterial) => {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.restCut = restCut;
        shader.vertexShader =
          'attribute vec4 color;\nvarying float vArmShare;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n\tvArmShare = color.r;',
          );
        shader.fragmentShader =
          'uniform float restCut;\nvarying float vArmShare;\n' +
          shader.fragmentShader.replace(
            '#include <alphatest_fragment>',
            'if ( diffuseColor.a < alphaTest && max( restCut, step( vArmShare, 0.5 ) ) > 0.5 ) discard;',
          );
      };
    };
    // The painted hands fade out under the lit copy while the figure moves (drawn over the sleeves,
    // their wrist inside the sleeve would otherwise show as white frills).
    const paintedHands: MeshBasicMaterial[] = [];
    // Plain cuff rings (the GLB's 'CuffClean') replace the source cuffs while the figure moves.
    const cleanCuffs: MeshBasicMaterial[] = [];
    let cutOn = true;
    // The painted hands show the 2D hands as seen from the front, exact at rest; turned in a
    // gesture that painting streaks. A lit silver copy of the hands fades in over them whenever the
    // figure leaves the resting pose, and out again once it settles.
    const litHands: MeshStandardMaterial[] = [];
    // The GLB's 'Fitted' morph is the body fitted to the portrait outline vertex by vertex: exact at
    // rest, crumpled once arms and hands move. It is blended out with the same fade, so gestures move
    // the clean mesh.
    const fitted: Mesh[] = [];
    let litLevel = 0;
    let litTime = performance.now();
    const updateCut = () => {
      const idle = actions.get('Idle');
      const atRest =
        !oneShot &&
        [...actions.values()].every(
          (a) => a === idle || !a.isRunning() || a.getEffectiveWeight() < 0.01,
        );
      if (atRest === cutOn) return;
      cutOn = atRest;
      restCut.value = atRest ? 1 : 0;
    };
    const draw = () => {
      if (disposed) return;
      updateCut();
      const now = performance.now();
      const step = Math.min((now - litTime) / 1000, 0.1) / 0.3;
      litTime = now;
      const target = cutOn ? 0 : 1;
      litLevel = reducedRef.current
        ? target
        : litLevel + Math.max(-step, Math.min(step, target - litLevel));
      for (const material of litHands) {
        material.opacity = litLevel;
        material.visible = litLevel > 0.001;
      }
      for (const material of cleanCuffs) {
        material.opacity = litLevel;
        material.visible = litLevel > 0.001;
      }
      for (const material of paintedHands) {
        const fading = litLevel > 0.001;
        if (material.transparent !== fading) {
          material.transparent = fading;
          material.needsUpdate = true;
        }
        material.opacity = 1 - litLevel;
        material.visible = litLevel < 0.999;
      }
      for (const mesh of fitted) {
        const index = mesh.morphTargetDictionary?.Fitted;
        if (index !== undefined && mesh.morphTargetInfluences)
          mesh.morphTargetInfluences[index] = 1 - litLevel;
      }
      renderer.render(scene, camera);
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
    const pick = (pool: string) => {
      const names = [...actions.keys()].filter(
        (name) => name === pool || name.startsWith(pool + '.'),
      );
      const fresh =
        names.length > 1 ? names.filter((name) => name !== lastVariant.get(pool)) : names;
      const name = fresh[Math.floor(Math.random() * fresh.length)];
      if (name) lastVariant.set(pool, name);
      return name;
    };
    const headNod = (size: number) => {
      if (nod >= 0) return;
      nod = 0;
      nodSize = size;
    };
    const play = (gesture: AvatarGesture) => {
      const pool = gesturePool[gesture];
      if (gesture === 'calm' || gesture === 'think') {
        calmHold = gesture === 'calm';
        fadeTo(pool);
        return;
      }
      // While listening (or with no nod clip) a nod is a head-only movement on top of the pose.
      if (gesture === 'nod' && (avatarSignal.get().activity === 'listening' || !pick('Nod'))) {
        headNod(0.09);
        return;
      }
      playClip(pick(pool));
    };
    const playClip = (name: string | undefined) => {
      const action = name ? actions.get(name) : undefined;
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
          nextBeat = elapsed + 2.5 + Math.random() * 2;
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
            if (object.morphTargetDictionary?.Fitted !== undefined) fitted.push(object);
            const list = Array.isArray(object.material) ? object.material : [object.material];
            const materials = list.map((material) => {
              if (!(material instanceof MeshStandardMaterial)) return material;
              if (material.name === 'Chrome' || material.name === 'Head') {
                // The vertex colour is the arm share for the clothing cut, not a tint.
                material.vertexColors = false;
                return material;
              }
              // Head and clothing show the 2D portrait projected onto the body, shading included.
              const cut = ['Fabric', 'Shirt', 'PortraitHands'].includes(material.name);
              if (cut && material.map) {
                // Mipmaps would average the outline alpha with neighbouring texels, so a thin cut
                // (a sliver beside a finger) would pass the alpha test; the canvas supersamples instead.
                material.map.generateMipmaps = false;
                material.map.minFilter = LinearFilter;
                material.map.needsUpdate = true;
              }
              const flat = new MeshBasicMaterial({
                name: material.name,
                map: material.map,
                // The traced head and the painted hands can show either face of a thin part.
                side: material.name.startsWith('Portrait') ? DoubleSide : material.side,
                // The clothing and hand textures' alpha is the portrait's outline: at rest the figure
                // stops at the 2D edge.
                alphaTest: cut ? 0.5 : 0,
              });
              if (material.name === 'PortraitHands') paintedHands.push(flat);
              else if (material.name === 'CuffClean') {
                flat.color.set('#f2f0ec');
                flat.side = DoubleSide;
                flat.transparent = true;
                flat.opacity = 0;
                flat.visible = false;
                cleanCuffs.push(flat);
              } else if (cut) cutClothing(flat);
              material.dispose();
              return flat;
            });
            object.material = Array.isArray(object.material) ? materials : materials[0];
            if (materials.some((material) => material.name === 'PortraitHands')) {
              // The hands are drawn last, depth-tested only against each other: a thigh, hip or
              // sleeve hem never cuts into them, at rest or in any gesture. Their wrist inside the
              // sleeve carries the portrait's cuff pixels, so it reads as the 2D cuff.
              object.renderOrder = 1;
              object.onBeforeRender = (target) => target.clearDepth();
              if (object instanceof SkinnedMesh) {
                // Two lit copies: one drawn over everything like the painted hands, so cuff and
                // sleeve rims crossing a turned wrist never notch the hand, but only up to the wrist
                // (the GLB's vertex green is the hand share; the forearm inside the sleeve is left
                // out); and one depth-tested in full, which closes the wrist between hand and cuff.
                const addLit = (onTop: boolean) => {
                  const lit = new MeshStandardMaterial({
                    name: 'HandsLit',
                    color: '#ececf0',
                    metalness: 1,
                    roughness: 0.05,
                    envMapIntensity: frame.silver,
                    side: DoubleSide,
                    transparent: true,
                    opacity: 0,
                  });
                  lit.visible = false;
                  if (onTop)
                    lit.onBeforeCompile = (shader) => {
                      shader.vertexShader =
                        'attribute vec4 color;\nvarying float vHandShare;\n' +
                        shader.vertexShader.replace(
                          '#include <begin_vertex>',
                          '#include <begin_vertex>\n\tvHandShare = color.g;',
                        );
                      shader.fragmentShader =
                        'varying float vHandShare;\n' +
                        shader.fragmentShader.replace(
                          '#include <clipping_planes_fragment>',
                          '#include <clipping_planes_fragment>\n\tif ( vHandShare < 0.5 ) discard;',
                        );
                    };
                  const copy = new SkinnedMesh(object.geometry, lit);
                  copy.bind(object.skeleton, object.bindMatrix);
                  copy.frustumCulled = false;
                  copy.renderOrder = onTop ? 2 : 0;
                  if (onTop) copy.onBeforeRender = (target) => target.clearDepth();
                  if (copy.morphTargetDictionary?.Fitted !== undefined) fitted.push(copy);
                  object.parent?.add(copy);
                  litHands.push(lit);
                };
                addLit(false);
                addLit(true);
              }
            }
            for (const material of materials) {
              if (!(material instanceof MeshStandardMaterial)) continue;
              material.envMapIntensity = frame.silver;
              // Polished like the portraits' glass-silver: crisp window highlights, no haze.
              material.roughness = 0.05;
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
        if (import.meta.env.DEV) {
          (window as unknown as { __ayuActor?: unknown }).__ayuActor = {
            clips: () => [...actions.keys()],
            play: (name: string) => playClip(name),
          };
        }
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
      // Listening: a nod when the person pauses after speaking, and a small acknowledging nod every
      // few seconds while they keep talking.
      if (activity === 'listening') {
        if (level > 0.12 && loudSince < 0) {
          loudSince = elapsed;
          nextListenNod = elapsed + 3.5 + Math.random() * 2.5;
        }
        if (loudSince >= 0 && level > 0.08 && elapsed > nextListenNod) {
          headNod(0.045);
          nextListenNod = elapsed + 3.5 + Math.random() * 2.5;
        }
        if (level < 0.04 && loudSince >= 0) {
          if (elapsed - loudSince > 0.6) headNod(0.09);
          loudSince = -1;
        }
      } else loudSince = -1;
      // Gesture driver: while a reply is spoken, small beats and explaining gestures follow the
      // voice every few seconds, with an open-handed gesture now and then in a long reply.
      if (activity === 'speaking' && !calmHold && !oneShot && elapsed > nextBeat && level > 0.08) {
        const roll = Math.random();
        if (elapsed - speakingSince > 10 && roll < 0.2) play('open');
        else playClip(pick(roll < 0.6 ? 'Beat' : 'Explain'));
        nextBeat = elapsed + 3.5 + Math.random() * 3;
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
        nodAngle = Math.sin(Math.min(1, nod / 0.9) * Math.PI * 2) * nodSize * (1 - nod / 0.9);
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
      environment?.dispose();
      for (const material of litHands) material.dispose();
      pmrem.dispose();
      draco.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [persona]);

  return <div ref={host} className="avatar-stage-3d" />;
}
