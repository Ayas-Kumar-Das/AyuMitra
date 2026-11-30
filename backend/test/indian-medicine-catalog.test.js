/** Exercises the real catalog SQL against PostgreSQL-compatible fixtures and
 * verifies cautious guide composition and privacy-preserving chat recognition.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createIndianMedicineCatalog } from '../src/medicines/indian-medicine-catalog.js';
import { createPatientMedicineSearch } from '../src/medicines/patient-medicine-search.js';
import { createMedicineGuides } from '../src/medicines/medicine-guides.js';
import { formulationDetails } from '../src/medicines/medicine-formulation.js';
import { createConversations } from '../src/conversations/conversation-manager.js';

test('full catalog query bridges Pacimol/Paracip with strength, handling and no catalog clutter', async () => {
  const db = new PGlite();
  await db.exec('CREATE TABLE indian_medicines(name text,salt_composition text)');
  for (const row of [
    ['Pacimol 650 Tablet', 'Paracetamol (650mg)'],
    ['Paracip 500 Tablet', 'Paracetamol (500mg)'],
    ['Pacimol MF Tablet', 'Paracetamol (500mg) + Mefenamic Acid (250mg)'],
    [
      'Zerodol-SP Tablet',
      'Aceclofenac (100mg) + Paracetamol (325mg) + Serratiopeptidase (15mg)',
    ],
  ])
    await db.query('INSERT INTO indian_medicines VALUES($1,$2)', row);
  const terms = [];
  const query = async (sql, args) => {
    terms.push(args);
    return (await db.query(sql, args)).rows;
  };
  const catalog = createIndianMedicineCatalog({ query }),
    guides = createMedicineGuides({
      path: ':memory:',
      env: {},
      fetcher: () => {
        throw Error('No external call expected');
      },
    });
  const service = createPatientMedicineSearch({ catalog, guides });
  try {
    for (const name of ['Pacimol', 'Paracip']) {
      const guide = (await service.search(name)).find(
        (row) => row.genericName === 'Paracetamol',
      );
      assert.ok(guide);
      assert.match(guide.name, new RegExp(name));
      assert.ok(guide.uses);
      assert.ok(guide.sideEffects.length);
      assert.match(guide.strengthNote, /Available as tablets/);
      assert.equal(guide.prescriptionCategory, 'common-otc');
      assert.equal(guide.drugRegistryUrl, 'https://drugregistry.abdm.gov.in');
      assert.equal('price' in guide, false);
      assert.equal('manufacturer' in guide, false);
    }
    const [combo] = await service.search('Zerodol-SP');
    assert.equal(combo.guideCoverage, 'partial');
    assert.match(combo.genericName, /Serratiopeptidase/);
    assert.ok(combo.unverifiedIngredients.includes('Serratiopeptidase'));
    assert.equal(combo.prescriptionCategory, 'prescription');
    assert.match(combo.sideEffects.join(' '), /Stomach|Indigestion/i);
    const context = await service.medicationContext(
      'I took Pacimol 650 and my stomach is burning',
    );
    assert.equal(context[0].genericName, 'Paracetamol');
    assert.equal(context[0].reportedName, 'Pacimol 650');
    assert.ok(
      terms
        .flat()
        .every((value) => typeof value !== 'string' || !value.includes('stomach')),
    );
    const ambiguous = await service.medicationContext("I'm taking Pacimol and feel sick");
    assert.equal(ambiguous[0].guideCoverage, 'ambiguous');
    assert.equal(ambiguous[0].formulationUnconfirmed, true);
    const calls = [];
    const manager = createConversations({
      store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
      medicationLookup: (text) => service.medicationContext(text),
      generate: async (request) => {
        calls.push(request);
        return { text: 'Synthetic educational fixture.', status: 'complete' };
      },
    });
    const session = await manager.start('account', {
      module: 'tann',
      mode: 'temporary',
      profileId: 'p',
    });
    await manager.send(
      'account',
      session.id,
      { text: "I'm taking Zerodol-SP and my stomach is burning" },
      {},
    );
    assert.match(calls[0].messages[0].content, /Zerodol-SP/);
    assert.match(calls[0].messages[0].content, /Serratiopeptidase/);
    assert.match(calls[0].messages[0].content, /partial/);
    await manager.end('account', session.id);
  } finally {
    guides.close();
    await db.close();
  }
});

test('unavailable catalog keeps offline guides and never turns unknown medicines into OTC', async () => {
  const guides = createMedicineGuides({
    path: ':memory:',
    env: {},
    fetcher: () => {
      throw Error('offline');
    },
  });
  const catalog = createIndianMedicineCatalog({
    query: async () => {
      throw Error('unavailable');
    },
  });
  try {
    const service = createPatientMedicineSearch({ catalog, guides });
    assert.equal((await service.search('Dolo'))[0].genericName, 'Paracetamol');
    assert.equal(catalog.status, 'unavailable');
    assert.equal(
      formulationDetails('Unknown tablet', 'Unknown ingredient (10mg)')
        .prescriptionCategory,
      'unverified',
    );
    assert.equal(
      formulationDetails('Paracetamol Infusion', 'Paracetamol (1000mg)')
        .prescriptionCategory,
      'unverified',
    );
    assert.match(
      formulationDetails('Fixture SR DT', 'Metformin (500mg)').strengthNote,
      /modified-release/,
    );
  } finally {
    guides.close();
  }
});

test('patient guide search shares concurrent lookups and caches the assembled response', async () => {
  let calls = 0;
  const catalog = {
    status: 'ready',
    async search() {
      calls++;
      return [{ name: 'Dolo 650 Tablet', salt_composition: 'Paracetamol (650mg)' }];
    },
  };
  const guides = createMedicineGuides({ path: ':memory:', env: {} });
  try {
    const service = createPatientMedicineSearch({ catalog, guides });
    const [first, concurrent] = await Promise.all([
      service.search('Dolo'),
      service.search('Dolo'),
    ]);
    assert.ok(first.length);
    assert.deepEqual(concurrent, first);
    assert.deepEqual(await service.search('Dolo'), first);
    assert.equal(calls, 1);
  } finally {
    guides.close();
  }
});

test('catalog punctuation is normalized without SQL wildcard injection and cached calls stay bounded', async () => {
  const calls = [];
  const catalog = createIndianMedicineCatalog({
    query: async (sql, args) => {
      calls.push({ sql, args });
      return [];
    },
  });
  await catalog.search('brand%_');
  await catalog.search('brand%_');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args[0], '%brand%');
  assert.match(calls[0].sql, /LIMIT 180/);
  assert.match(calls[0].sql, /public.indian_medicines/);
});

test('Pan-D punctuation variants group ingredient sets and retain individual formulations', async () => {
  const db = new PGlite();
  await db.exec('CREATE TABLE indian_medicines(name text,salt_composition text)');
  const rows = [
    ['Mpan-D Capsule PR', 'Pantoprazole (40mg) + Domperidone (30mg)'],
    ['Pan-D Capsule PR', 'Domperidone (30mg) + Pantoprazole (40mg)'],
    ['Pantocid-D Capsule PR', 'Pantoprazole (40 mg) + Domperidone (30 mg)'],
    ['Pan-D Tablet', 'Pantoprazole (40mg) + Domperidone (10mg)'],
    ['Pan-D Capsule', 'Pantoprazole (40mg) + Domperidone (30mg)'],
  ];
  for (const row of rows)
    await db.query('INSERT INTO indian_medicines VALUES($1,$2)', row);
  const guides = createMedicineGuides({ path: ':memory:', env: {} }),
    catalog = createIndianMedicineCatalog({
      query: async (sql, args) => (await db.query(sql, args)).rows,
    }),
    service = createPatientMedicineSearch({ catalog, guides });
  try {
    const variants = await Promise.all(
      ['pan-', 'pan-d', 'pan d', 'pand'].map((query) => service.search(query)),
    );
    for (const result of variants) {
      assert.ok(result.length <= 6);
      assert.equal(result[0].name, 'Pan-D');
      assert.match(result[0].genericName, /Domperidone|Pantoprazole/);
      assert.equal(result.length, 1);
      assert.ok(result[0].brandExamples.includes('Pantocid-D'));
      assert.ok(result[0].formulations.length >= 3);
      assert.doesNotMatch(result[0].compositionSubtitle, /10mg|30mg/);
      assert.match(result[0].uses, /heartburn|acid reflux/);
      assert.doesNotMatch(result[0].strengthNote, /Strength describes/);
    }
    assert.deepEqual(
      variants.map((result) => result[0].id),
      Array(4).fill(variants[0][0].id),
    );
  } finally {
    guides.close();
    await db.close();
  }
});

test('ingredient prefixes choose generic titles and combine NA, strengths and recognizable brands once', async () => {
  const db = new PGlite();
  await db.exec('CREATE TABLE indian_medicines(name text,salt_composition text)');
  for (const row of [
    ['PAN 20 Tablet', 'Pantoprazole (20mg)'],
    ['PAN 40 Tablet', 'Pantoprazole (40mg)'],
    ['PAN 80 Injection', 'Pantoprazole (80mg)'],
    ['PAN Tablet (NA)', 'Pantoprazole (NA)'],
    ['Panpure 40 Tablet', 'Pantoprazole (40mg)'],
    ['Pantop 40 Tablet', 'Pantoprazole (40mg)'],
    ['Pantocid 40 Tablet', 'Pantoprazole (40mg)'],
    ['Paracip 500 Tablet', 'Paracetamol (500mg)'],
    ['Paracip 650 Tablet', 'Paracetamol (650mg)'],
    ['Dolo 650 Tablet', 'Paracetamol (650mg)'],
    ['Calpol 500 Tablet', 'Paracetamol (500mg)'],
    ['Pacimol 650 Tablet', 'Paracetamol (650mg)'],
    ['Azithral 250 Tablet', 'Azithromycin (250mg)'],
  ])
    await db.query('INSERT INTO indian_medicines VALUES($1,$2)', row);
  const guides = createMedicineGuides({ path: ':memory:', env: {} }),
    catalog = createIndianMedicineCatalog({
      query: async (sql, args) => (await db.query(sql, args)).rows,
    }),
    service = createPatientMedicineSearch({ catalog, guides });
  try {
    const pan = await service.search('pan');
    assert.equal(pan.filter((g) => g.genericName === 'Pantoprazole').length, 1);
    assert.equal(pan[0].name, 'Pantoprazole');
    assert.deepEqual(pan[0].availableStrengths, ['20mg', '40mg', '80mg']);
    assert.doesNotMatch(JSON.stringify(pan), /\(NA\)/);
    assert.ok(pan[0].brandExamples.includes('PAN 40'));
    const para = await service.search('parac');
    assert.equal(para.length, 1);
    assert.equal(para[0].name, 'Paracetamol');
    assert.ok(para[0].brandExamples.includes('Dolo 650'));
    assert.ok(para[0].brandExamples.some((name) => name.startsWith('Paracip')));
    const azith = await service.search('azith');
    assert.equal(azith[0].name, 'Azithromycin');
  } finally {
    guides.close();
    await db.close();
  }
});
