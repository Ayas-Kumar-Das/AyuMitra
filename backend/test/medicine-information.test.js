/** Checks that education maps match exact ingredients and leave combinations unclassified. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { medicineInformation } from '../src/health-reference/medicine-information.js';
test('medicine education requires an exact recognized single ingredient', () => {
  assert.equal(medicineInformation('Paracetamol (500mg)').uses, 'Relief of pain and fever.');
  assert.equal(medicineInformation('Paracetamol (500mg) + Caffeine (30mg)'), null);
  assert.equal(medicineInformation('Unknown ingredient'), null);
  assert.equal(medicineInformation(null), null);
});
