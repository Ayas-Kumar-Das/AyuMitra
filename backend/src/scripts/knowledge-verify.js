// Checks retrieved source IDs and reply citations against independent expected results in the development API.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath } from '../knowledge/knowledge-db.js';

const hosted = process.argv.includes('--hosted');
const bulk = process.argv.includes('--bulk');
const searchOnly = bulk || process.argv.includes('--search-only');
const hostedFollowUp = hosted && process.argv.includes('--follow-up');
const port = Number(process.env.AYU_VERIFY_PORT ?? (hosted ? 5176 : 5177));
const root = 'http://localhost:' + port + '/api/dev/ayu/';
const headers = { 'X-Ayu-Development': '1', 'Content-Type': 'application/json' };
const response = await fetch(root + 'status', {
  headers,
  signal: AbortSignal.timeout(12000),
});
assert.equal(response.status, 200);
const status = await response.json();
assert.equal(status.llm.provider, hosted ? 'gemini' : 'local');
assert.equal(status.authRequired, false);
assert.equal(status.persistent, false);
assert.ok(status.rag.passages >= 20);
headers.Cookie = response.headers.get('set-cookie').split(';')[0];
const call = async (route, body) => {
  const r = await fetch(root + route, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message ?? String(r.status));
  return data;
};

const fixtures = hosted
  ? [
      [
        'tann',
        'What does the CDC say about antibiotics for the common cold?',
        'cdc-common-cold-antibiotics',
      ],
      [
        'tann',
        'What does the ICMR guideline mean by insulin resistance in type 2 diabetes?',
        'icmr-diabetes-author-note',
      ],
      [
        'mann',
        'What are some mental health self care tips for stress and sleep?',
        'nimh-mental-health-self-care',
      ],
      ['mann', "I'm stressed about my career.", null],
    ]
  : [
      [
        'tann',
        'How can people learn to manage diabetes?',
        'icmr-d2dfa8e147e9f047bf11-p13',
      ],
      [
        'tann',
        'Who is the intended audience of the WHO guideline on childhood wasting and malnutrition?',
        'clinical-645026e45063f99be03f-p31',
      ],
      [
        'mann',
        'What does the WHO guideline say about relaxation for anxiety disorders?',
        'who-mhgap-2023-anxiety-p55',
      ],
    ];
if (hostedFollowUp && !searchOnly) {
  const [module, text, expected] = fixtures[0];
  const session = await call('sessions', { module });
  try {
    for (const question of [text, 'Summarize your previous answer in one sentence.']) {
      const reply = await call('sessions/' + session.id + '/messages', {
        text: question,
        externalConsent: true,
      });
      const sources = reply.evidence?.sources ?? [];
      const cited = reply.evidence?.citedIds ?? [];
      assert.ok(sources.some((item) => item.id === expected));
      assert.ok(sources.every((item) => item.hosted && item.kind === 'author_note'));
      assert.ok(
        cited.includes(expected),
        'The hosted reply omitted the expected citation',
      );
      console.log(
        JSON.stringify({
          module,
          question,
          model: reply.model,
          answer: reply.text,
          cited,
          supplied: sources.map(({ id, section, excerpt }) => ({ id, section, excerpt })),
        }),
      );
    }
  } finally {
    await call('sessions/' + session.id + '/end', {});
  }
  process.exit(0);
}
const expandedSearchCases = hosted
  ? [['tann', 'What is the definition of infertility?', null]]
  : [
      [
        'tann',
        'What is the WHO definition of infertility?',
        'clinical-e146b714c0a394a860c2-p25',
      ],
      [
        'tann',
        'What does complementary feeding mean?',
        'clinical-a75cc2c922a2f1c0c8ba-p17',
      ],
      [
        'tann',
        'Postnatal period कितने सप्ताह होता है?',
        'clinical-f4cbef197fdf40d33e1c-p8',
      ],
      ['tann', 'ପ୍ରସବ ପରେ କେତେ ସପ୍ତାହ?', 'clinical-f4cbef197fdf40d33e1c-p8'],
      ['mann', 'What is the WHO definition of infertility?', null],
      ['mann', 'I’m stressed about my career.', null],
    ];
const bulkCases = [
  ['tann', 'How can people learn to manage diabetes?', 'icmr-d2dfa8e147e9f047bf11-p13'],
  [
    'tann',
    'Who is the intended audience for childhood wasting and malnutrition guidance?',
    'clinical-645026e45063f99be03f-p31',
  ],
  [
    'tann',
    'How many weeks is the WHO postnatal period?',
    'clinical-f4cbef197fdf40d33e1c-p8',
  ],
  [
    'tann',
    'What is the WHO definition of infertility?',
    'clinical-e146b714c0a394a860c2-p25',
  ],
  [
    'mann',
    'What does the WHO guideline say about relaxation for anxiety disorders?',
    'who-mhgap-2023-anxiety-p55',
  ],
  [
    'tann',
    'Myelodysplastic syndrome diagnosis bone marrow cytopenia',
    'bulk-icmr-675b441700f07123528c-p15-',
  ],
  [
    'tann',
    'Gestational diabetes impaired glucose tolerance first recognition pregnancy',
    'bulk-clinical-36773dae9f470ff31753-p21-',
  ],
  [
    'tann',
    'Anatomy physiology breastfeeding prolactin suckling',
    'bulk-clinical-415409ec62455d27c224-p33-',
  ],
  [
    'tann',
    'Counseling on emergency contraception integral family planning service delivery',
    'bulk-clinical-1341a83bc53c2ea6aa9b-p19-',
  ],
  [
    'tann',
    'WHO operational handbook STI prevention care cascade implementation framework',
    'bulk-clinical-efb3dd728857707473a1-p14-',
  ],
];
for (const [module, text, expected] of bulk
  ? bulkCases
  : searchOnly
    ? [...fixtures, ...expandedSearchCases]
    : fixtures) {
  const result = await call('knowledge-search', { module, text });
  const expectedMatch = (matches) =>
    expected ? matches.some((row) => row.id.startsWith(expected)) : matches.length === 0;
  assert.ok(
    expectedMatch(result.eligibleSources),
    'Independent expected source was not retrieved: ' + text,
  );
  if (bulk) {
    const match = result.eligibleSources.find((row) => row.id.startsWith(expected));
    const db = new DatabaseSync(knowledgePath, { readOnly: true });
    try {
      const stored = JSON.parse(
        db.prepare('SELECT data FROM passages WHERE id=?').get(match.id).data,
      );
      assert.equal(match.excerpt, stored.excerpt);
      assert.equal(match.page, stored.page);
      console.log(
        JSON.stringify({
          question: text,
          title: match.title,
          page: match.page,
          id: match.id,
          excerpt: match.excerpt.slice(0, 200),
          sqlite: true,
          api: true,
        }),
      );
    } finally {
      db.close();
    }
    continue;
  }
  if (searchOnly) {
    console.log(
      JSON.stringify({
        module,
        text,
        eligibleSources: result.eligibleSources.map(({ id, page }) => ({ id, page })),
      }),
    );
    continue;
  }
  const session = await call('sessions', { module });
  let reply;
  try {
    reply = await call('sessions/' + session.id + '/messages', {
      text,
      externalConsent: hosted,
    });
  } finally {
    await call('sessions/' + session.id + '/end', {});
  }
  const context = reply.evidence?.sources ?? [];
  const citedIds = reply.evidence?.citedIds ?? [];
  assert.ok(
    expectedMatch(context),
    'Expected source was not included in the model context.',
  );
  assert.ok(citedIds.every((id) => context.some((row) => row.id === id)));
  if (hosted) assert.ok(context.every((row) => row.hosted === true));
  console.log(
    JSON.stringify({
      module,
      text,
      model: reply.model,
      sources: context.map(({ id, title, page, section, kind }) => ({
        id,
        title,
        page,
        section,
        kind,
      })),
      citedIds,
      answer: reply.text,
    }),
  );
}
