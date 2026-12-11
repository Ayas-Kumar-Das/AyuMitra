// Generic-first medicine search: ingredient keys, focused suggestions, typo matching, routes
// and the compact chat facts. Uses an in-memory stand-in for Neon, so no network is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { genericKey, searchKey } from '../src/medicines/medicine-generic-key.js';
import { createMedicineGenerics } from '../src/medicines/medicine-generics.js';
import { handleMedicineGenericRoute } from '../src/routes/medicine-generic-routes.js';

test('different ways of writing the same ingredients share one generic key', () => {
  for (const [a, b] of [
    ['Paracetamol (650mg)', 'Paracetamol 650 mg'],
    [
      'Amoxycillin  (500mg) + Clavulanic Acid (125mg)',
      'Amoxicillin 500mg + Potassium Clavulanate 125mg',
    ],
    ['Domperidone (30mg) + Pantoprazole (40mg)', 'Pantoprazole Sodium 40mg + Domperidone 30mg'],
    ['Paracetamol Acetaminophen 500mg', 'Paracetamol (500mg)'],
  ])
    assert.equal(genericKey(a), genericKey(b), a);
  assert.equal(genericKey('Vitamin D3 (60000IU)'), 'cholecalciferol');
  assert.equal(genericKey('Ferrous Sulphate (150mg)'), 'ferrous sulphate');
  assert.equal(genericKey('Losartan Potassium (50mg)'), 'losartan');
  assert.equal(searchKey('Pan-D 40'), 'pand40');
});

// A tiny fake of the two tables, answering only the queries the service makes.
const lookup = [
  {
    search_key: 'pandcapsulepr',
    label: 'Pan-D Capsule PR',
    generic_key: 'domperidone+pantoprazole',
    kind: 'brand',
    rank: 990,
  },
  {
    search_key: 'panderm++cream',
    label: 'Panderm + + Cream',
    generic_key: 'clobetasol+miconazole',
    kind: 'brand',
    rank: 900,
  },
  {
    search_key: 'dolo650tablet',
    label: 'Dolo 650 Tablet',
    generic_key: 'paracetamol',
    kind: 'brand',
    rank: 999,
  },
  {
    search_key: 'doloxycv625tablet',
    label: 'Doloxy-CV 625 Tablet',
    generic_key: 'amoxycillin+clavulanic acid',
    kind: 'brand',
    rank: 400,
  },
  {
    search_key: 'crocinadvancetablet',
    label: 'Crocin Advance Tablet',
    generic_key: 'paracetamol',
    kind: 'brand',
    rank: 980,
  },
  {
    search_key: 'paracetamol',
    label: 'Paracetamol',
    generic_key: 'paracetamol',
    kind: 'generic',
    rank: 3000,
  },
];
const generics = {
  paracetamol: {
    key: 'paracetamol',
    name: 'Paracetamol',
    category: 'Pain relief',
    brand_count: 1916,
  },
  'domperidone+pantoprazole': {
    key: 'domperidone+pantoprazole',
    name: 'Domperidone + Pantoprazole',
    category: 'Stomach & digestion',
    brand_count: 2884,
  },
  'clobetasol+miconazole': {
    key: 'clobetasol+miconazole',
    name: 'Clobetasol + Miconazole',
    category: 'Skin',
    brand_count: 40,
  },
  'amoxycillin+clavulanic acid': {
    key: 'amoxycillin+clavulanic acid',
    name: 'Amoxycillin + Clavulanic Acid',
    category: 'Infections',
    brand_count: 900,
  },
};
const fakeQuery = async (text, [first, second]) => {
  if (/FROM public\.medicine_search_lookup/.test(text)) {
    const prefix = first.slice(0, -1);
    return lookup
      .filter((row) => row.search_key.startsWith(prefix))
      .sort(
        (a, b) =>
          Number(b.search_key === second) - Number(a.search_key === second) ||
          Number(b.kind === 'generic') - Number(a.kind === 'generic') ||
          b.rank - a.rank,
      );
  }
  if (/FROM public\.medicine_generics WHERE key = ANY/.test(text) && /food_note/.test(text))
    return [
      {
        key: 'paracetamol',
        name: 'Paracetamol',
        category: 'Pain relief',
        food_note: 'Can usually be taken with or without food.',
        side_effects: ['Nausea', 'Stomach pain'],
        serious_signs: null,
        warnings: { pregnancy: { verdict: 'Use with caution', note: 'Long note' } },
        habit_forming: false,
        brand_count: 1916,
        strengths: [
          { strength: '1000mg', form: 'Infusion', brandCount: 3 },
          { strength: '650mg', form: 'Tablet', brandCount: 552 },
        ],
      },
    ];
  if (/FROM public\.medicine_generics WHERE key = ANY/.test(text))
    return first.map((key) => generics[key]).filter(Boolean);
  if (/FROM public\.medicine_generics WHERE key = \$1/.test(text))
    return generics[first]
      ? [
          {
            ...generics[first],
            ingredients: ['Paracetamol'],
            uses: [],
            how_to_take: [],
            side_effects: [],
            warnings: {},
            strengths: [],
            forms: [],
            brands: [],
            sources: [],
          },
        ]
      : [];
  return [];
};
const service = createMedicineGenerics({ query: fakeQuery, reviewedGuide: async () => null });

test('a typed brand shows one suggestion under its generic, without look-alike names', async () => {
  const pan = await service.suggest('pan d');
  assert.deepEqual(
    pan.results.map((row) => row.name),
    ['Domperidone + Pantoprazole'],
  );
  assert.equal(pan.results[0].matchedBrand, 'Pan-D Capsule PR');
  const dolo = await service.suggest('dolo');
  assert.deepEqual(
    dolo.results.map((row) => row.name),
    ['Paracetamol'],
  );
  assert.equal((await service.suggest('paracetamol')).results[0].matchedBrand, undefined);
});

test('typos find the closest popular name, and nonsense finds nothing', async () => {
  const typo = await service.suggest('crocn');
  assert.equal(typo.fuzzy, true);
  assert.equal(typo.results[0].name, 'Paracetamol');
  assert.deepEqual((await service.suggest('qwertyx')).results, []);
});

test('routes validate input, explain empty results and report missing medicines', async () => {
  const url = (path) => new URL('http://local' + path);
  const empty = await handleMedicineGenericRoute(url('/api/medicines/suggest?q=qwertyx'), service);
  assert.match(empty.hint, /generic \(ingredient\) name/);
  await assert.rejects(handleMedicineGenericRoute(url('/api/medicines/suggest?q='), service), {
    code: 'invalid_search',
  });
  await assert.rejects(
    handleMedicineGenericRoute(url('/api/medicines/generic?key=missing'), service),
    { code: 'medicine_not_found' },
  );
  assert.equal(
    (await handleMedicineGenericRoute(url('/api/medicines/generic?key=paracetamol'), service))
      .medicine.name,
    'Paracetamol',
  );
  assert.equal(await handleMedicineGenericRoute(url('/api/medicines/other'), service), undefined);
  await assert.rejects(
    handleMedicineGenericRoute(url('/api/medicines/everyday'), createMedicineGenerics({ env: {} })),
    { code: 'medicines_unavailable' },
  );
});

test('chat facts are compact, free of unchecked verdicts, dose-free and list the commonest strengths first', async () => {
  const facts = (await service.chatFacts(['paracetamol'])).get('paracetamol');
  assert.equal(facts.cautionFor, undefined);
  assert.match(facts.suitability, /pharmacist/);
  assert.deepEqual(facts.strengthsSold, ['650mg tablet', '1000mg infusion']);
  assert.equal(facts.withFood, 'Can usually be taken with or without food.');
  assert.doesNotMatch(JSON.stringify(facts), /\b(?:once|twice|daily|every \d)/i);
});
