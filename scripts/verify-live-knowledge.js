// Verifies live Neon-backed citations using public, synthetic educational turns.
// Prints only status, source titles/pages and scores; never replies or session credentials.
const origin = new URL(
  process.env.AYU_SMOKE_ORIGIN || 'https://ayumitra-care.vercel.app',
);
if (origin.protocol !== 'https:' || origin.username || origin.password)
  throw new Error('Use a credential-free HTTPS origin.');
const base = origin.origin;
let cookie = '',
  failed = false;
const active = [];
function failure(message) {
  failed = true;
  console.log('FAIL ' + message);
  if (process.env.GITHUB_ACTIONS === 'true') console.log('::error::' + message);
}
async function call(path, body) {
  const response = await fetch(base + '/api/preview/ayu/' + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(55000),
    headers: {
      'X-Ayu-Preview': '1',
      Origin: base,
      Cookie: cookie,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
  const value = await response.json();
  if (response.status !== 200)
    throw new Error(
      'HTTP ' + response.status + ' ' + (value.error?.code || 'unexpected_response'),
    );
  return value;
}
function verifyCitations(reply, label) {
  const cited = new Set(reply.evidence?.citedIds || []),
    sources = (reply.evidence?.sources || []).filter(
      (source) => source.storage === 'neon' && cited.has(source.id),
    );
  if (reply.status !== 'complete' || !sources.length) {
    failure(label + ': no completed Neon-cited answer');
    return;
  }
  console.log(
    JSON.stringify({
      check: label,
      status: 'PASS',
      sources: sources.map((source) => ({
        title: source.title,
        page: source.page,
        score: source.score,
        similarity: source.similarity,
      })),
    }),
  );
}
try {
  const status = await call('status');
  if (
    !status.llm?.tann ||
    status.rag?.source !== 'neon' ||
    !status.rag?.ready ||
    status.rag?.passages !== 3420 ||
    status.rag?.vectors !== 3420
  )
    throw new Error('Neon readiness/count verification failed');
  console.log(
    'Neon readiness: PASS, ' + status.rag.count + ' documents, 3420 passages/vectors',
  );
  const direct = await call('sessions', { module: 'tann' });
  active.push(direct.id);
  verifyCitations(
    await call('sessions/' + direct.id + '/messages', {
      text: 'According to ICMR, what are dengue warning signs? Explain briefly for general education.',
      externalConsent: true,
    }),
    'Direct clinical lookup',
  );
  const triage = await call('sessions', { module: 'tann' });
  active.push(triage.id);
  const first = await call('sessions/' + triage.id + '/messages', {
    text: 'I have a mild fever in a synthetic adult example.',
    externalConsent: true,
  });
  if (first.status !== 'complete' || first.recentHistory?.length !== 2)
    throw new Error('Opening synthetic turn did not complete with verified history');
  if (first.evidence?.citedIds?.length || first.citations?.length)
    failure('Opening triage unexpectedly exposed citations');
  else console.log('Opening triage citation deferral: PASS');
  verifyCitations(
    await call('sessions/' + triage.id + '/messages', {
      text: 'In this synthetic scenario, what ICMR dengue warning signs should someone watch for? Keep this general and educational.',
      externalConsent: true,
      recentHistory: first.recentHistory,
      historyReceipt: first.historyReceipt,
    }),
    'Turn-two clinical lookup',
  );
} catch (error) {
  failure(error.cause?.code || error.message);
} finally {
  for (const id of active) await call('sessions/' + id + '/end', {}).catch(() => {});
}
process.exitCode = failed ? 1 : 0;
