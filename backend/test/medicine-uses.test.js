import test from 'node:test';
import assert from 'node:assert/strict';
import { createUseTally } from '../src/medicines/medicine-uses.js';
import { createIndianMedicineCatalog } from '../src/medicines/indian-medicine-catalog.js';

test('a use listed by one stray brand is not shown', () => {
  const tally = createUseTally();
  for (let i = 0; i < 99; i++) tally.add(['Treatment of Allergic conditions'], 'tablet');
  tally.add(['Treatment of Depression', 'Treatment of Panic disorder'], 'tablet');
  assert.deepEqual(tally.supported(), ['Allergic conditions']);
});

test('a use shared by most brands of a rarer form is kept', () => {
  const tally = createUseTally();
  for (let i = 0; i < 200; i++) tally.add(['Treatment of Bacterial infections'], 'tablet');
  for (let i = 0; i < 5; i++) tally.add(['Treatment of Bacterial eye infections'], 'drop');
  assert.deepEqual(tally.supported(), ['Bacterial infections', 'Bacterial eye infections']);
});

test('a brand row is limited to the uses its generic supports', async () => {
  const catalog = createIndianMedicineCatalog({
    query: async (text) =>
      text.includes('medicine_generics')
        ? [{ key: 'levocetirizine', uses: ['Allergic conditions'] }]
        : [
            {
              name: 'Odd Tablet',
              salt_composition: 'Levocetirizine (5mg)',
              catalog_uses: 'Treatment of Depression; Treatment of Panic disorder',
            },
          ],
  });
  const [row] = await catalog.search('odd');
  assert.equal(row.catalog_uses, 'Allergic conditions');
});
