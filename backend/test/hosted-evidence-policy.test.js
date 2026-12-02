/** Checks review-page readability and canonical STW permission without external calls.
 * Local-index integration checks skip when a checkout has no prepared database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath } from '../src/knowledge/knowledge-db.js';
import { cleanClinicalExcerpt } from '../src/knowledge/medical-document-search.js';
import {
  readableClinicalExcerpt,
  permitsHostedEvidence,
} from '../src/knowledge/hosted-evidence-policy.js';

test('review-page readability accepts compact columns and rejects empty or garbled OCR', () => {
  const text =
    'DENGUE FEVER\nSymptoms     Warning signs\nFever and headache     Persistent vomiting and abdominal pain require assessment.\nUse the original workflow to confirm relationships between clinical findings and care decisions.';
  assert.equal(readableClinicalExcerpt(text), true);
  assert.equal(cleanClinicalExcerpt(text).includes('     '), false);
  for (const value of [
    '',
    'Page 2\n---',
    'x '.repeat(150),
    '#%? '.repeat(150),
    '\uFFFD'.repeat(150),
    'a'.repeat(150),
  ]) {
    assert.equal(readableClinicalExcerpt(value), false);
  }
  assert.equal(readableClinicalExcerpt(text + '\u0000'), false);
});

test(
  'canonical readable dengue STW can reach hosted generation, with provenance and embedding gates intact',
  { skip: !existsSync(knowledgePath) },
  (t) => {
    const db = new DatabaseSync(knowledgePath, { readOnly: true });
    try {
      const rows = db
        .prepare(
          "SELECT data FROM passages WHERE module='tann' AND json_extract(data,'$.reviewRequired')=1",
        )
        .all();
      const stored = rows
        .map((row) => JSON.parse(row.data))
        .find(
          (source) =>
            /dengue/i.test(source.excerpt) &&
            /icmr\.gov\.in/.test(source.url ?? '') &&
            readableClinicalExcerpt(source.excerpt),
        );
      if (!stored) {
        t.skip('No prepared dengue STW fixture in local index');
        return;
      }
      const source = { ...stored, excerpt: cleanClinicalExcerpt(stored.excerpt) };
      assert.equal(permitsHostedEvidence(source, 'google-synthetic'), true);
      for (const altered of [
        { ...source, publisherHomepageOnly: true },
        { ...source, module: 'mann' },
        { ...source, url: 'https://example.com' },
        { ...source, publisher: 'Unknown' },
        { ...source, excerpt: '' },
        { ...source, excerpt: source.excerpt + ' Altered.' },
        { ...source, sourceHash: 'forged' },
      ]) {
        assert.equal(permitsHostedEvidence(altered, 'google-synthetic'), false);
      }
      assert.equal(permitsHostedEvidence(source, 'embed'), false);
    } finally {
      db.close();
    }
  },
);
