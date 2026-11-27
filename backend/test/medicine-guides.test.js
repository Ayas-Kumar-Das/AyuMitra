/** Verifies patient-facing fields, exact identity, offline safety and turn wiring. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMedicineGuides } from '../src/medicines/medicine-guides.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
import { createLabelSimplifier } from '../src/medicines/simplify-drug-label.js';
import { formulationDetails } from '../src/medicines/medicine-formulation.js';

test('offline Pan-D punctuation variants have direct uses and concise strength copy', async () => {
  const store = createMedicineGuides({ path: ':memory:', env: {} });
  try {
    const guides = await Promise.all(
      ['pan-d', 'pan d', 'pand'].map((query) => store.search(query)),
    );
    for (const rows of guides) {
      assert.equal(rows[0].name, 'Pan-D');
      assert.match(rows[0].uses, /Relieves heartburn and acid reflux/);
      assert.doesNotMatch(
        rows[0].uses,
        /Combination suitability|A verified patient-friendly/,
      );
    }
    const details = formulationDetails(
      'Pan-D Capsule PR',
      'Pantoprazole (40mg) + Domperidone (30mg)',
    );
    assert.equal(details.strengthNote, '40mg + 30mg · modified-release capsules.');
    assert.equal(
      formulationDetails('Cetirizine Tablet', 'Cetirizine (10mg)').prescriptionCategory,
      'prescription',
    );
  } finally {
    store.close();
  }
});

test('Indian brands and generic names share complete cached patient guides', async () => {
  const store = createMedicineGuides({
    path: ':memory:',
    env: {},
    fetcher: () => {
      throw Error('No external call expected');
    },
  });
  try {
    assert.ok((await store.prewarm()).aliases >= 100);
    const queries = [
      'azithromycin',
      'azee',
      'paracetamol',
      'dolo',
      'crocin',
      'calpol',
      'pantoprazole',
      'pan-d',
      'pan-40',
      'pantocid',
      'augmentin',
      'amoxicillin',
      'combiflam',
      'ibuprofen',
      'zerodol',
      'aceclofenac',
      'montair',
      'montelukast',
      'levocetirizine',
      'cetirizine',
      'zifi',
      'cefixime',
      'emeset',
      'ondansetron',
      'glycomet',
      'metformin',
      'telma',
      'telmisartan',
      'atorva',
      'atorvastatin',
      'allegra',
      'fexofenadine',
      'shelcal',
      'becosules',
      'ors',
      'digene',
      'gelusil',
      'limcee',
      'dolo 650',
      'cyclopam',
      'meftal-spas',
      'avil',
      'atarax',
      'betadine',
      'candid',
    ];
    for (const query of queries) {
      const [guide] = await store.search(query);
      assert.ok(guide, query);
      for (const key of ['name', 'genericName', 'uses', 'precautions', 'sourceUrl'])
        assert.ok(guide[key], query + ' ' + key);
      assert.ok(guide.sideEffects.length, query);
      assert.ok(guide.urgentSigns.length, query);
    }
    assert.equal((await store.search('azee'))[0].genericName, 'Azithromycin');
    assert.equal(
      (await store.search('pan-d'))[0].genericName,
      'Pantoprazole + Domperidone',
    );
    assert.equal((await store.search('candid'))[0].genericName, 'Clotrimazole');
  } finally {
    store.close();
  }
});

test('public label simplifier requires consent gates, exact evidence and complete safe output', async () => {
  const sections = {
    uses: 'Relieves seasonal sneezing.',
    sideEffects: 'Drowsiness can occur.',
    precautions: 'Avoid alcohol because it increases drowsiness.',
  };
  let calls = 0;
  const generate = async () => {
    calls++;
    return {
      status: 'complete',
      text: JSON.stringify(
        Object.fromEntries(
          Object.entries(sections).map(([key, value]) => [
            key,
            { text: value, evidence: value },
          ]),
        ),
      ),
    };
  };
  const env = {
    GEMINI_FREE_TIER_CONFIRMED: 'true',
    AYU_DEV_GOOGLE_SYNTHETIC: 'true',
    AYUTANN_LLM_PROVIDER: 'gemini',
  };
  assert.ok((await createLabelSimplifier({ env, generate })(sections)).uses);
  assert.equal(calls, 1);
  assert.equal(await createLabelSimplifier({ env: {}, generate })(sections), null);
  assert.equal(calls, 1);
  assert.equal(
    await createLabelSimplifier({
      env,
      generate: async () => ({
        status: 'complete',
        text: JSON.stringify({
          uses: { text: 'Take 2 tablets.', evidence: sections.uses },
        }),
      }),
    })(sections),
    null,
  );
  assert.equal(
    await createLabelSimplifier({
      env,
      generate: async () => {
        throw Error('quota');
      },
    })(sections),
    null,
  );
});

test('uncached labels keep original warnings with either simplification or deterministic fallback', async () => {
  for (const simplified of [
    null,
    {
      uses: 'Helps with seasonal symptoms.',
      sideEffects: ['Sleepiness can occur.'],
      precautions: 'Avoid alcohol.',
    },
  ]) {
    let calls = 0;
    const store = createMedicineGuides({
      path: ':memory:',
      env: {},
      simplify: async () => simplified,
      fetcher: async (url) => {
        calls++;
        return Response.json(
          url.includes('rxnav')
            ? { idGroup: {} }
            : {
                results: [
                  {
                    openfda: {
                      brand_name: ['FixtureLabel'],
                      generic_name: ['Fixture ingredient'],
                    },
                    indications_and_usage: ['Relieves seasonal symptoms.'],
                    adverse_reactions: ['Sleepiness can occur.'],
                    warnings: ['Severe trouble breathing needs urgent help.'],
                  },
                ],
              },
        );
      },
    });
    try {
      const guide = await store.lookup('FixtureLabel');
      assert.equal(guide.genericName, 'Fixture ingredient');
      assert.equal(
        guide.status,
        simplified ? 'source-grounded-summary' : 'label-excerpt',
      );
      assert.match(guide.urgentSigns.join(' '), /Severe trouble breathing/);
      const count = calls;
      assert.deepEqual(await store.lookup('FixtureLabel'), guide);
      assert.equal(calls, count);
    } finally {
      store.close();
    }
  }
});

test('offline household guides expose education without pharmacy fields', async () => {
  const store = createMedicineGuides({
    path: ':memory:',
    env: {},
    fetcher: () => {
      throw Error('offline');
    },
  });
  try {
    const status = await store.prewarm();
    assert.ok(status.aliases >= 40);
    for (const name of [
      'Dolo 650',
      'Pan-D',
      'Pan-40',
      'Augmentin 625',
      'Combiflam',
      'Telmisartan',
      'Ondansetron',
      'ORS',
    ]) {
      const guide = await store.lookup(name);
      assert.ok(guide?.uses);
      assert.ok(guide.sideEffects.length);
      assert.ok(guide.precautions);
      assert.match(guide.sourceUrl, /^https:\/\//);
      for (const field of ['price', 'manufacturer', 'pack_size', 'salt_composition'])
        assert.equal(field in guide, false);
    }
    assert.equal(await store.lookup('nonexistent medicine'), null);
    assert.equal(
      await store.lookup('Dolo 650 extra unknown variant', { external: false }),
      null,
    );
    assert.equal(store.medicationContext('I have pan discomfort.').length, 0);
    assert.equal(
      store
        .medicationContext('Taking Zerodol-SP now.')
        .some((row) => row.reportedName === 'Zerodol'),
      false,
    );
    const context = store.medicationContext(
      "I've been taking Combiflam for 2 days and now my stomach is burning",
    );
    assert.equal(context[0].reportedName, 'Combiflam');
    assert.match(context[0].sideEffects.join(' '), /Stomach burning/);
    assert.notEqual((await store.lookup('Pan-D')).id, (await store.lookup('Pan-40')).id);
  } finally {
    store.close();
  }
});

test('exact FDA identity is cached and mismatched labels cannot become a guide', async () => {
  let calls = 0;
  const store = createMedicineGuides({
    path: ':memory:',
    env: {},
    fetcher: async (url) => {
      calls++;
      if (url.includes('rxnav')) return Response.json({ idGroup: {} });
      return Response.json({
        results: [
          { openfda: { brand_name: ['FixtureBrand'], generic_name: ['ACETAMINOPHEN'] } },
        ],
      });
    },
  });
  try {
    const first = await store.lookup('FixtureBrand');
    assert.ok(first.uses);
    const count = calls;
    assert.deepEqual(await store.lookup('FixtureBrand'), first);
    assert.equal(calls, count);
    assert.equal(await store.lookup('DifferentBrand'), null);
    const attempted = calls;
    assert.equal(await store.lookup('my patient is taking unknown'), null);
    assert.equal(calls, attempted);
  } finally {
    store.close();
  }
});

test('Neon guide migration stores only public JSON and mirror errors keep offline guides available', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { readFileSync } = await import('node:fs');
  const db = new PGlite();
  await db.exec(
    readFileSync(
      new URL('../migrations/002_medicine_guides.sql', import.meta.url),
      'utf8',
    ),
  );
  await db.query('INSERT INTO medicine_guides (key,data) VALUES ($1,$2)', [
    'fixture',
    JSON.stringify({ name: 'Fixture' }),
  ]);
  assert.equal(
    (await db.query('SELECT data FROM medicine_guides')).rows[0].data.name,
    'Fixture',
  );
  const sql = async (strings, ...values) => {
    let query = strings[0];
    for (let index = 0; index < values.length; index++)
      query += '$' + (index + 1) + strings[index + 1];
    return (await db.query(query, values)).rows;
  };
  const mirrored = createMedicineGuides({ path: ':memory:', env: {}, sql });
  try {
    assert.equal((await mirrored.prewarm()).remoteStatus, 'ready');
    assert.ok(
      (await db.query('SELECT count(*) AS n FROM medicine_guides')).rows[0].n >= 40,
    );
  } finally {
    mirrored.close();
    await db.close();
  }
  const store = createMedicineGuides({
    path: ':memory:',
    env: {},
    sql: async () => {
      throw Error('offline');
    },
  });
  try {
    assert.equal((await store.prewarm()).remoteStatus, 'unavailable');
    assert.ok((await store.lookup('Combiflam')).sideEffects.length);
  } finally {
    store.close();
  }
});

test('Tann receives medication context across turns; Mann does not', async () => {
  const requests = [];
  const service = createConversations({
    store: {
      profile: async () => ({ id: 'profile', kind: 'self', details: { age: 30 } }),
    },
    generate: async (request) => {
      requests.push(request);
      return { text: 'Synthetic test fixture.', status: 'complete' };
    },
  });
  for (const module of ['tann', 'mann']) {
    const session = await service.start('account', {
      module,
      mode: 'temporary',
      profileId: 'profile',
    });
    await service.send(
      'account',
      session.id,
      { text: "I've been taking Combiflam for 2 days and now my stomach is burning" },
      {},
    );
    const system = requests.at(-1).messages[0].content;
    if (module === 'tann') {
      assert.match(system, /User-reported medication context/);
      assert.match(system, /Combiflam/);
      assert.match(system, /Stomach burning/);
      assert.match(system, /Never advise abruptly stopping/);
      await service.send('account', session.id, { text: 'Could it be related?' }, {});
      assert.match(requests.at(-1).messages[0].content, /Combiflam/);
    } else assert.doesNotMatch(system, /User-reported medication context/);
    await service.end('account', session.id);
  }
});

test('offers reviewed alias spellings without resolving a mistyped medicine', async () => {
  const guides = createMedicineGuides({ path: ':memory:', env: {} });
  const { createPatientMedicineSearch } = await import(
    '../src/medicines/patient-medicine-search.js'
  );
  const search = createPatientMedicineSearch({ guides, env: {}, externalLookup: false });
  const results = await search.search('Combiflan');
  assert.equal(results.length, 0);
  assert.deepEqual(results.didYouMean, ['Combiflam']);
  assert.equal((await search.search('Xombiflam')).didYouMean, undefined);
});
