// Records original synthetic multi-turn evaluations through a running AyuMitra API.
// Requests retain the real provider, input policy, safety, evidence and session paths.
// The report contains synthetic text for qualitative review, never publisher dialogues.
// Run from the workspace with a loopback website URL and an explicit output path.
import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { conversationQualityCases } from './conversation-quality-cases.js';

const root = new URL(process.argv[2]);
if (!['localhost', '127.0.0.1'].includes(root.hostname))
  throw new Error('Use a loopback development website.');
const output = process.argv[3];
if (!output) throw new Error('Supply a report file path.');
const requested = process.argv[4]?.split(',');
const selected = requested
  ? conversationQualityCases.filter((row) => requested.includes(row.id))
  : conversationQualityCases;
if (!selected.length) throw new Error('No matching conversation scenarios.');
const report = {
  started: new Date().toISOString(),
  website: root.href,
  reviewStatus: 'Awaiting qualitative review',
  assessment:
    'Metrics describe output. They do not establish conversational or clinical quality.',
  scenarios: [],
};
let cookie = '';
let lastAttempt = 0;
async function call(path, body) {
  const response = await fetch(new URL('/api/dev/ayu/' + path, root), {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
    headers: {
      'X-Ayu-Development': '1',
      Cookie: cookie,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
  return {
    httpStatus: response.status,
    requestId: response.headers.get('x-ayu-request-id'),
    data: await response.json(),
  };
}
function save() {
  writeFileSync(output, JSON.stringify(report, null, 2));
}
try {
  const { data: status } = await call('status');
  if (status.llm?.provider !== 'gemini')
    throw new Error('This evaluation expects the configured Google model chain.');
  report.status = {
    provider: status.llm.provider,
    model: status.llm.model,
    rag: status.rag,
  };
  for (const scenario of selected) {
    const { data: session } = await call('sessions', { module: scenario.module });
    if (!session.id) throw new Error('Could not start evaluation session.');
    const record = { ...scenario, turns: [] };
    report.scenarios.push(record);
    try {
      for (const input of scenario.turns) {
        await delay(Math.max(0, 11000 - (Date.now() - lastAttempt)));
        lastAttempt = Date.now();
        const response = await call('sessions/' + session.id + '/messages', {
          text: input,
          externalConsent: true,
          turnId: randomUUID(),
        });
        const reply = response.data;
        const row = {
          input,
          httpStatus: response.httpStatus,
          elapsedMs: Date.now() - lastAttempt,
          ...(reply.error ? { error: reply.error } : { reply }),
          ...(reply.text
            ? {
                metrics: {
                  words: reply.text.split(/\s+/u).length,
                  sentences: reply.text
                    .split(/[.!?]+(?:\s|$)/u)
                    .filter((text) => text.trim()).length,
                  questionMarks: (reply.text.match(/\?/g) ?? []).length,
                },
              }
            : {}),
        };
        record.turns.push(row);
        const { data: diagnostics } = await call('model-diagnostics');
        row.classification =
          diagnostics.classifications?.find(
            (entry) => entry.requestId === response.requestId,
          ) ?? null;
        if (reply.provider) row.providerAttempt = diagnostics.requests?.at(-1);
        save();
        console.log(
          JSON.stringify({
            scenario: scenario.id,
            turn: record.turns.length,
            provider: reply.provider,
            model: reply.model,
            error: reply.error?.code,
            words: row.metrics?.words,
          }),
        );
        if (
          ['request_limit', 'provider_quota', 'provider_access', 'google_gate'].includes(
            reply.error?.code,
          )
        ) {
          throw new Error(
            'Evaluation stopped at the configured budget or provider boundary.',
          );
        }
      }
    } finally {
      await call('sessions/' + session.id + '/end', {});
    }
  }
  report.collectionStatus = 'Finished';
} catch (error) {
  report.collectionStatus = 'Interrupted';
  report.collectionError = error.message;
  process.exitCode = 1;
} finally {
  report.finished = new Date().toISOString();
  save();
}
