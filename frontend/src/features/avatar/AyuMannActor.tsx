// Plays the AyuMann figure on the landing page from short see-through video clips. Voice activity,
// loudness and reply gestures arrive through avatar-signal; loudness opens the mouth.

/** Draws the AyuMann figure on a transparent canvas and reports when its first frame is ready. */
import { useEffect, useRef } from 'react';
import type { Persona } from '../../services/api';
import { avatarSignal, type AvatarActivity, type AvatarGesture } from './avatar-signal';
import clipData from './figure-clips.json';

// Every video frame holds three pictures, top to bottom: the figure's colour, its transparency, and
// a strip with the same moment's mouth open. `mouth` in figure-clips.json is where the strip belongs.
const frame = { width: 1216, height: 864, mouth: 272 };
const videoHeight = frame.height * 2 + frame.mouth;

type ClipName =
  | 'idle'
  | 'listen'
  | 'think'
  | 'calm'
  | 'explain1'
  | 'explain2'
  | 'beat'
  | 'open'
  | 'greet'
  | 'reassure'
  | 'nod';
type ClipInfo = { mouth: number[] | null };
const clips = clipData as Record<Persona, Record<ClipName, ClipInfo>>;
// Loaded after the resting clip, so that a voice chat can open with a wave straight away.
const earlyClips: ClipName[] = ['greet', 'listen', 'think'];
// Only a voice chat uses these, so they are not downloaded before one starts.
const voiceClips: ClipName[] = ['explain1', 'beat', 'nod', 'calm', 'reassure', 'open', 'explain2'];

/** Calm and think are loops that replace the resting one; the others play once. */
const gestureClips: Record<Exclude<AvatarGesture, 'calm' | 'think'>, ClipName[]> = {
  explain: ['explain1', 'explain2'],
  reassure: ['reassure'],
  open: ['open'],
  greet: ['greet'],
  nod: ['nod'],
};
const baseClip: Record<AvatarActivity, ClipName> = {
  idle: 'idle',
  connecting: 'idle',
  listening: 'listen',
  thinking: 'think',
  speaking: 'idle',
};
const fadeSeconds = 0.45;

const vertexSource = `
attribute vec2 corner;
varying vec2 at;
void main() {
  at = vec2(corner.x * 0.5 + 0.5, 0.5 - corner.y * 0.5);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const fragmentSource = `
precision highp float;
varying vec2 at;
uniform sampler2D before;
uniform sampler2D after;
uniform vec2 beforeMouth;
uniform vec2 afterMouth;
uniform float fade;
uniform float open;
const vec2 size = vec2(${frame.width}.0, ${frame.height}.0);
const vec2 sheet = vec2(${frame.width}.0, ${videoHeight}.0);
const float strip = ${frame.mouth}.0;
vec4 figure(sampler2D clip, vec2 mouth) {
  // Half a pixel in from each picture's edge, so its neighbour never bleeds in.
  vec2 pixel = clamp(at * size, vec2(0.5), size - 0.5);
  vec3 colour = texture2D(clip, pixel / sheet).rgb;
  float alpha = texture2D(clip, (pixel + vec2(0.0, size.y)) / sheet).g;
  vec2 inside = pixel - mouth;
  float edge = min(min(inside.x, inside.y), min(strip - inside.x, strip - inside.y));
  if (mouth.x >= 0.0 && edge > 1.0) {
    vec3 opened = texture2D(clip, (inside + vec2(0.0, size.y * 2.0)) / sheet).rgb;
    colour = mix(colour, opened, open * smoothstep(1.0, 18.0, edge));
  }
  // Video compression leaves a faint haze in the empty surroundings.
  alpha = smoothstep(0.03, 0.97, alpha);
  return vec4(colour * alpha, alpha);
}
void main() {
  gl_FragColor = mix(figure(before, beforeMouth), figure(after, afterMouth), fade);
}`;

type Layer = {
  name: ClipName;
  video: HTMLVideoElement;
  texture: WebGLTexture;
  /** Time of the picture now in the texture, or -1 before the first one. */
  shown: number;
  /** True when the video has a picture that is not in the texture yet. */
  fresh: boolean;
};

function buildProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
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
    const canvas = document.createElement('canvas');
    canvas.width = frame.width;
    canvas.height = frame.height;
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true });
    const program = gl && buildProgram(gl);
    if (!gl || !program) {
      callbacks.current.onFail();
      return;
    }
    let disposed = false;
    let raf = 0;
    const abort = new AbortController();
    const layers = new Map<ClipName, Layer>();
    const urls: string[] = [];
    const fail = () => {
      if (disposed) return;
      disposed = true;
      callbacks.current.onFail();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      fail();
    };
    canvas.addEventListener('webglcontextlost', lost);
    element.appendChild(canvas);

    gl.useProgram(program);
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      beforeMouth: uniform('beforeMouth'),
      afterMouth: uniform('afterMouth'),
      fade: uniform('fade'),
      open: uniform('open'),
    };
    gl.uniform1i(uniform('before'), 0);
    gl.uniform1i(uniform('after'), 1);

    const load = async (name: ClipName) => {
      const file = (persona === 'masculine' ? 'male-' : 'female-') + name + '.mp4';
      const response = await fetch('/models/figure/' + file, { signal: abort.signal });
      if (!response.ok) throw new Error('figure_clip_' + response.status);
      // A missing file is answered with the app's own page, which is not a video.
      const blob = await response.blob();
      if (disposed) return;
      const url = URL.createObjectURL(new Blob([blob], { type: 'video/mp4' }));
      urls.push(url);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.loop = name === 'idle' || name === 'listen' || name === 'think' || name === 'calm';
      video.src = url;
      await new Promise<void>((resolve, reject) => {
        video.addEventListener('loadeddata', () => resolve(), { once: true });
        video.addEventListener('error', () => reject(new Error('figure_clip_unplayable')), {
          once: true,
        });
        video.load();
      });
      const texture = gl.createTexture();
      if (disposed || !texture) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const layer: Layer = { name, video, texture, shown: -1, fresh: true };
      // The screen refreshes far more often than the clip changes: copy each picture only once.
      if ('requestVideoFrameCallback' in video) {
        const arrived = () => {
          layer.fresh = true;
          if (!disposed) video.requestVideoFrameCallback(arrived);
        };
        video.requestVideoFrameCallback(arrived);
      }
      layers.set(name, layer);
    };

    let current: Layer | undefined;
    let previous: Layer | undefined;
    let fade = 1;
    let base: ClipName = 'idle';
    let calmHold = false;
    let pending: AvatarGesture | null = null;
    let lastGestureId = avatarSignal.get().gesture?.id ?? 0;
    let lastActivity: AvatarActivity = avatarSignal.get().activity;
    let lastVoice = avatarSignal.get().voice;
    let lastExplain: ClipName | undefined;
    let elapsed = 0;
    let speakingSince = 0;
    let nextBeat = 0;
    let loudSince = -1;
    let nextListenNod = 0;
    let level = 0;
    let peak = 0.25;
    let mouth = 0;
    let drawnMouth = -1;
    let queued: ClipName | undefined;

    const start = (video: HTMLVideoElement) => {
      void video.play().catch((error: unknown) => {
        // Battery savers may forbid even silent video: the still picture is shown instead.
        if (error instanceof DOMException && error.name === 'NotAllowedError') fail();
      });
    };
    const show = (name: ClipName) => {
      const next = layers.get(name);
      if (!next) return;
      // Cutting a blend short is seen as a jump, so the newest request waits for it to finish.
      if (previous) {
        queued = next === current ? undefined : name;
        return;
      }
      queued = undefined;
      if (next === current) return;
      next.video.currentTime = 0;
      next.shown = -1;
      next.fresh = true;
      if (!reducedRef.current) start(next.video);
      previous = current;
      current = next;
      fade = previous ? 0 : 1;
    };
    const playing = () => (current && !current.video.loop ? current : undefined);
    const settle = () => {
      const wanted = calmHold ? 'calm' : baseClip[avatarSignal.get().activity];
      base = layers.has(wanted) ? wanted : 'idle';
      if (!playing()) show(base);
    };
    const playOnce = (name: ClipName) => {
      if (reducedRef.current || calmHold || playing() || !layers.has(name)) return;
      show(name);
    };
    const play = (gesture: AvatarGesture) => {
      if (gesture === 'calm') {
        calmHold = true;
        settle();
      } else if (gesture === 'think') {
        if (layers.has('think') && !playing()) show('think');
      } else {
        const choices = gestureClips[gesture].filter((name) => name !== lastExplain);
        const name = choices[Math.floor(Math.random() * choices.length)];
        if (gesture === 'explain') lastExplain = name;
        playOnce(name);
      }
    };

    const loadAll = async (names: ClipName[]) => {
      for (const name of names) {
        if (disposed || reducedRef.current) return;
        // One missing movement is not worth losing the figure: the resting clip stands in for it.
        await load(name).catch(() => undefined);
        if (!disposed && baseClip[avatarSignal.get().activity] === name) settle();
      }
    };
    let early: Promise<void> | undefined;
    let voiceClipsAsked = false;
    const loadVoiceClips = async () => {
      if (voiceClipsAsked || !early) return;
      voiceClipsAsked = true;
      await early;
      await loadAll(voiceClips);
    };

    const onSignal = () => {
      const state = avatarSignal.get();
      if (state.voice !== lastVoice) {
        lastVoice = state.voice;
        calmHold = false;
        if (state.voice) void loadVoiceClips();
        if (state.voice) play('greet');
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
        settle();
        if (state.activity === 'speaking') {
          speakingSince = elapsed;
          nextBeat = elapsed + 2.5 + Math.random() * 2;
          if (pending) play(pending);
          pending = null;
        }
      }
    };

    const upload = (layer: Layer, unit: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, layer.texture);
      const { video } = layer;
      if (video.readyState < 2 || video.seeking || video.currentTime === layer.shown) return false;
      if ('requestVideoFrameCallback' in video && !layer.fresh) return false;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      layer.shown = video.currentTime;
      layer.fresh = false;
      return true;
    };
    const place = (target: WebGLUniformLocation | null, layer: Layer) => {
      const box = clips[persona][layer.name].mouth;
      gl.uniform2f(target, box ? box[0] : -1, box ? box[1] : -1);
    };
    const draw = (delta: number) => {
      if (!current) return;
      // Wait for the new clip's first picture, then blend it in.
      let changed = upload(current, 1);
      if (current.shown < 0) {
        if (!previous) return;
      } else fade = Math.min(1, fade + delta / fadeSeconds);
      const from = previous ?? current;
      if (from !== current) changed = upload(from, 0) || changed;
      if (!changed && !previous && Math.abs(mouth - drawnMouth) < 0.004) return;
      drawnMouth = mouth;
      if (from === current) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, current.texture);
      }
      place(uniforms.beforeMouth, from);
      place(uniforms.afterMouth, current);
      gl.uniform1f(uniforms.fade, fade * fade * (3 - 2 * fade));
      gl.uniform1f(uniforms.open, mouth);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (fade >= 1 && previous) {
        previous.video.pause();
        previous = undefined;
        if (queued) show(queued);
      }
    };

    const unsubscribe = avatarSignal.subscribe(onSignal);
    let running = true;
    let last = performance.now();
    const tick = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      const awake = liveRef.current && !document.hidden && !reducedRef.current;
      if (awake !== running) {
        running = awake;
        for (const layer of [previous, current])
          if (layer && awake) start(layer.video);
          else layer?.video.pause();
      }
      if (!current) return;
      if (!awake) {
        if (reducedRef.current) draw(1);
        return;
      }
      elapsed += delta;
      const { activity } = avatarSignal.get();
      const heard = activity === 'speaking' || activity === 'listening' ? avatarSignal.volume() : 0;
      level += (heard - level) * Math.min(1, delta * (heard > level ? 26 : 14));

      // The mouth follows the loudness of the voice, measured against how loud this voice gets, with
      // a quick flutter so that a long even sound still looks spoken.
      peak = Math.max(0.12, level, peak - delta * 0.04);
      const spoken = activity === 'speaking' ? Math.max(0, level / peak - 0.12) / 0.88 : 0;
      const flutter = 0.64 + 0.36 * Math.sin(elapsed * 21) * Math.sin(elapsed * 8.3 + 1);
      mouth += (Math.min(1, spoken * flutter) - mouth) * Math.min(1, delta * 24);

      // Listening: a nod when the person pauses after speaking, and one now and then as they talk.
      if (activity === 'listening') {
        if (level > 0.12 && loudSince < 0) {
          loudSince = elapsed;
          nextListenNod = elapsed + 5 + Math.random() * 3;
        }
        if (loudSince >= 0 && level > 0.08 && elapsed > nextListenNod) {
          playOnce('nod');
          nextListenNod = elapsed + 6 + Math.random() * 4;
        }
        if (level < 0.04 && loudSince >= 0) {
          if (elapsed - loudSince > 0.8) playOnce('nod');
          loudSince = -1;
        }
      } else loudSince = -1;
      // Speaking: small beats and explaining gestures every few seconds, an open one now and then.
      if (activity === 'speaking' && !playing() && elapsed > nextBeat && level > 0.08) {
        const roll = Math.random();
        if (elapsed - speakingSince > 10 && roll < 0.2) play('open');
        else if (roll < 0.55) playOnce('beat');
        else play('explain');
        nextBeat = elapsed + 5 + Math.random() * 3;
      }
      // A gesture ends in the resting pose: hand back to the loop just before its last picture.
      const once = playing();
      if (once && once.video.currentTime > once.video.duration - fadeSeconds - 0.06) show(base);
      draw(delta);
    };

    void (async () => {
      try {
        await load('idle');
      } catch {
        if (!abort.signal.aborted) fail();
        return;
      }
      if (disposed) return;
      show('idle');
      raf = requestAnimationFrame(tick);
      const waitForPicture = () => {
        if (disposed) return;
        if (!current || current.shown < 0) requestAnimationFrame(waitForPicture);
        else callbacks.current.onReady();
      };
      waitForPicture();
      early = loadAll(earlyClips);
      if (avatarSignal.get().voice) void loadVoiceClips();
    })();
    if (import.meta.env.DEV) {
      (window as unknown as { __ayuActor?: unknown }).__ayuActor = {
        clips: () => [...layers.keys()],
        play: (name: ClipName) => show(name),
        now: () => ({ clip: current?.name, time: current?.video.currentTime, mouth, fade }),
      };
    }

    return () => {
      disposed = true;
      abort.abort();
      cancelAnimationFrame(raf);
      unsubscribe();
      canvas.removeEventListener('webglcontextlost', lost);
      for (const { video, texture } of layers.values()) {
        video.pause();
        video.removeAttribute('src');
        video.load();
        gl.deleteTexture(texture);
      }
      for (const url of urls) URL.revokeObjectURL(url);
      gl.deleteBuffer(corners);
      gl.deleteProgram(program);
      canvas.remove();
    };
  }, [persona]);

  return <div ref={host} className="avatar-stage-3d" />;
}
