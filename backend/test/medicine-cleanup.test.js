import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMedicine, isMedicineKey } from '../src/medicines/medicine-cleanup.js';

test('unchecked verdicts, other-form tips and leftover text are removed', () => {
  const row = cleanMedicine({
    key: 'itraconazole',
    category: 'Eye care',
    uses: ['Fungal infections'],
    forms: ['Capsule'],
    how_it_works: 'This medicine contains Itraconazole.',
    serious_signs: 'Common Side Effects of this medicine: nausea',
    how_to_take: ['Swallow with water.', 'It is for external use only.'],
    warnings: { children: { verdict: 'Not to be used' } },
  });
  assert.equal(row.category, 'Infections');
  assert.equal(row.how_it_works, null);
  assert.equal(row.serious_signs, null);
  assert.deepEqual(row.how_to_take, ['Swallow with water.']);
  assert.deepEqual(row.warnings, {});
});

test('eye drops keep their category and grouped non-medicines are excluded', () => {
  const drops = { key: 'natamycin', category: 'Eye care', uses: ['Fungal infections of eye'] };
  assert.equal(cleanMedicine({ ...drops, forms: ['Drops'] }).category, 'Eye care');
  assert.equal(isMedicineKey('skin care'), false);
});
