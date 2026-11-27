// Reads a Google model reply a piece at a time and reports whether the reply finished. The
// Gemini adapter uses it to stream text for both assistants.

/** Reads Google streaming events and passes text fragments to the conversation layer.
 * A stream must complete successfully before its reply can be treated as final.
 */

import { ApiError } from '../routes/api-error.js';

const stop = (status, code, message) => new ApiError(status, code, message);
export async function openGoogleStream(fetcher, url, options) {
  let response;
  try {
    response = await fetcher(url, { ...options, redirect: 'error' });
  } catch (error) {
    if (options.signal.aborted) throw options.signal.reason;
    throw stop(
      502,
      'provider_unavailable',
      'Google text generation is temporarily unavailable.',
    );
  }
  if (
    response.ok &&
    response.body &&
    response.headers.get('content-type')?.includes('text/event-stream')
  )
    return response.body;
  if (response.ok) {
    await response.body?.cancel();
    throw stop(502, 'provider_payload', 'Google returned an unexpected response format.');
  }
  const info = (await response.json().catch(() => null))?.error;
  const detail = Array.isArray(info?.details) ? info.details : [];
  const reasons = detail.map((row) => row?.reason ?? '').join(' ');
  const message = info?.message ?? '';
  const restricted =
    /billing|payment|permission|credential|api.key|consumer.invalid|service.disabled/i.test(
      reasons,
    ) ||
    /(?:billing|payment).{0,20}(?:required|disabled|not enabled|inactive)|(?:enable|activate) billing|invalid (?:credentials|api key)|permission denied/i.test(
      message,
    );
  if (restricted || [401, 402, 403].includes(response.status)) {
    throw stop(
      503,
      'provider_access',
      'Google rejected credentials, billing, or provider permissions.',
    );
  }
  let error;
  if (response.status === 429 && info?.status === 'RESOURCE_EXHAUSTED') {
    error = stop(429, 'provider_quota', 'Google reported quota exhaustion.');
    // Explicit project/account-wide or zero quota applies across the chain.
    error.noFallback = detail.some((row) =>
      row?.violations?.some(
        (item) =>
          !item.quotaDimensions?.model ||
          !url.includes('/' + item.quotaDimensions.model + ':') ||
          String(item.quotaValue) === '0',
      ),
    );
    if (!detail.some((row) => row?.violations?.length)) error.noFallback = true;
  } else if (
    response.status === 404 &&
    info?.status === 'NOT_FOUND' &&
    /model/i.test(reasons + ' ' + message)
  ) {
    error = stop(503, 'model_unavailable', 'The selected Google model is unavailable.');
  } else if ([500, 502, 503, 504].includes(response.status)) {
    error = stop(
      503,
      'provider_overloaded',
      'Google text generation is temporarily unavailable.',
    );
  } else {
    throw stop(503, 'provider_request', 'Google rejected the model request.');
  }
  const retry = response.headers.get('retry-after');
  const seconds = detail
    .find((row) => row?.retryDelay)
    ?.retryDelay?.match(/^(\d+(?:\.\d+)?)s$/)?.[1];
  const dateDelay = retry && Date.parse(retry);
  error.retryMs = Math.max(
    Number(seconds ?? 0) * 1000,
    !retry
      ? 0
      : /^\d+(?:\.\d+)?$/.test(retry)
        ? Number(retry) * 1000
        : Number.isFinite(dateDelay)
          ? dateDelay - Date.now()
          : 3000,
  );
  throw error;
}

// Read server events across network chunks and forward complete text fragments to the caller.
export async function readGoogleStream(body, onDelta) {
  const decoder = new TextDecoder();
  let buffer = '',
    text = '',
    finish,
    usage;
  function parse(frame) {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (!data) return;
    let value;
    try {
      value = JSON.parse(data);
    } catch {
      throw stop(502, 'stream_interrupted', 'Google sent an invalid stream event.');
    }
    const candidate = value.candidates?.[0];
    if (
      value.promptFeedback?.blockReason ||
      (candidate?.finishReason &&
        !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))
    ) {
      throw stop(
        422,
        'provider_safety',
        'Google stopped the response under its content controls.',
      );
    }
    if (candidate?.finishReason) finish = candidate.finishReason;
    const parts = candidate?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (part?.thought || typeof part?.text !== 'string' || !part.text) continue;
        text += part.text;
        if (text.length > 10000)
          throw stop(502, 'provider_payload', 'Google exceeded the response size limit.');
        onDelta?.(part.text);
      }
    }
    if (value.usageMetadata)
      usage = {
        input: value.usageMetadata.promptTokenCount,
        output: value.usageMetadata.candidatesTokenCount,
        total: value.usageMetadata.totalTokenCount,
      };
  }
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    if (buffer.length > 262144)
      throw stop(502, 'provider_payload', 'Google exceeded the stream buffer limit.');
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop();
    frames.forEach(parse);
  }
  parse(buffer + decoder.decode());
  if (!finish)
    throw stop(
      502,
      'stream_interrupted',
      'The Google stream ended before its completion event. Retry in this chat.',
    );
  if (!text.trim())
    throw stop(
      502,
      'provider_payload',
      'Google completed the request without a readable reply. Retry in this chat.',
    );
  return {
    text,
    status: finish === 'STOP' ? 'complete' : 'truncated',
    usage: usage ?? null,
  };
}
