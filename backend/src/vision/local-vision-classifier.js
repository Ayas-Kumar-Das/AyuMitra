// Screens uploaded photos for visual similarity using the supplied local model.
// Failures return no matches so ordinary chat can continue.
import { readFile } from 'node:fs/promises';
import * as ort from 'onnxruntime-web';
let sessionPromise;
async function load() {
  sessionPromise ??= (async () => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    const labels = JSON.parse(
      await readFile(
        new URL('../../models/labels_4domain.json', import.meta.url),
        'utf8',
      ),
    );
    const session = await ort.InferenceSession.create(
      await readFile(
        new URL('../../models/ayumitra_vision_4domain.onnx', import.meta.url),
      ),
      { executionProviders: ['wasm'] },
    );
    return { ort, labels, session };
  })().catch((error) => {
    sessionPromise = undefined;
    throw error;
  });
  return sessionPromise;
}
export function cleanVisionLabel(rawLabel) {
  const [prefix, ...rest] = rawLabel.split(':');
  const domain = /eye/i.test(prefix)
    ? 'Eye'
    : /oral/i.test(prefix)
      ? 'Oral'
      : /nail/i.test(prefix)
        ? 'Nail'
        : 'Skin';
  const condition = rest
    .join(':')
    .trim()
    .replace(/^\d+\.?\s*/u, '')
    .replace(/\s*(?:-\s*)?\d+(?:\.\d+)?K?\s*$/iu, '')
    .trim();
  return { domain, condition, rawLabel };
}
export function selectVisualMatches(ranked) {
  const best = ranked[0];
  return (
    best?.confidence >= 0.35 ? ranked.filter((row) => row.domain === best.domain) : ranked
  ).slice(0, 3);
}
export function everydayVisionLabel(condition) {
  if (/fungal|tinea/i.test(condition)) return 'Ringworm / Fungal Skin Infection';
  if (/wart|viral/i.test(condition)) return 'Viral Skin Bumps / Warts';
  if (/eczema|atopic/i.test(condition)) return 'Eczema / Dry Irritated Skin';
  if (/cataract/i.test(condition)) return 'Eye Cloudiness (Cataract)';
  if (/clubbing/i.test(condition)) return 'Nail Curve Changes (Clubbing)';
  if (/melanom|carcinoma|malignant/i.test(condition))
    return 'Skin or tissue change needing specialist review (' + condition + ')';
  return condition;
}
export async function classifyImageLocally(input) {
  const start = performance.now();
  try {
    const { ort, labels, session } = await load();
    const sharp = (await import('sharp')).default;
    const bytes = Buffer.isBuffer(input)
      ? input
      : Buffer.from(input.replace(/^data:image\/[^;]+;base64,/, ''), 'base64');
    if (bytes.length > 1.5 * 1024 * 1024) return { ok: false, predictions: [] };
    const { data, info } = await sharp(bytes, { limitInputPixels: 40000000 })
      .rotate()
      .resize(224, 224, { fit: 'fill' })
      .flatten({ background: '#fff' })
      .toColourspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.channels !== 3) throw Error('Invalid channels');
    const pixels = 224 * 224,
      values = new Float32Array(3 * pixels);
    const mean = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225];
    for (let i = 0; i < pixels; i++)
      for (let c = 0; c < 3; c++)
        values[c * pixels + i] = (data[i * 3 + c] / 255 - mean[c]) / std[c];
    const result = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', values, [1, 3, 224, 224]),
    });
    const logits = Array.from(result[session.outputNames[0]].data, Number);
    if (logits.length !== Object.keys(labels).length || !logits.every(Number.isFinite))
      throw Error('Invalid logits');
    const max = Math.max(...logits),
      weights = logits.map((value) => Math.exp(value - max)),
      total = weights.reduce((a, b) => a + b, 0);
    const ranked = weights
      .map((weight, index) => ({
        ...cleanVisionLabel(labels[index]),
        confidence: weight / total,
      }))
      .sort((a, b) => b.confidence - a.confidence);
    const predictions = selectVisualMatches(ranked).map((row) => ({
      ...row,
      displayLabel: everydayVisionLabel(row.condition),
    }));
    return {
      ok: true,
      predictions,
      inferenceMs: Math.round(performance.now() - start),
      classCount: logits.length,
      probabilitySum: weights.reduce((sum, value) => sum + value / total, 0),
    };
  } catch {
    return { ok: false, predictions: [] };
  }
}

// Loading the session verifies the model and its operators, not just file presence.
export async function getVisionClassifierStatus() {
  try {
    const { labels } = await load();
    return {
      ready: true,
      classes: Object.keys(labels).length,
      model: 'EfficientNet-B0-4Domain',
      runtime: 'onnxruntime-web-wasm',
    };
  } catch {
    return {
      ready: false,
      classes: 0,
      model: 'EfficientNet-B0-4Domain',
      runtime: 'onnxruntime-web-wasm',
    };
  }
}
