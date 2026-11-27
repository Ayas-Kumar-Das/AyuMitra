// Searches the bundled short reference notes for both assistants. Chat routes can use it when
// the larger knowledge library is unavailable or a narrower collection is appropriate.

/** Builds a small in-memory search index from approved reference notes when the persistent index is absent. */

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const defaultRoot = new URL('../../datasets/local-reference/', import.meta.url);
const ignored = new Set(
  'what when where could would should will about have does from with this that they them which help there their some many most into can for the are and how why was were'.split(
    ' ',
  ),
);
const words = (value) => [
  ...new Set(
    (value.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(
      (word) => !ignored.has(word),
    ),
  ),
];

export function createRetrieval(root = defaultRoot) {
  const db = new DatabaseSync(':memory:');
  try {
    const inventory = JSON.parse(readFileSync(new URL('inventory.json', root), 'utf8'));
    if (!Array.isArray(inventory) || !inventory.length || inventory.length > 40)
      throw new Error('Inventory invalid');
    db.exec(
      'CREATE VIRTUAL TABLE refs USING fts5(id UNINDEXED, module UNINDEXED, terms, excerpt)',
    );
    const add = db.prepare('INSERT INTO refs VALUES (?,?,?,?)');
    const sources = new Map();
    const required = new Map();
    for (const { file, terms, requires = [], ...source } of inventory) {
      if (
        !/^[\w-]+\.txt$/.test(file) ||
        !source.id ||
        sources.has(source.id) ||
        !source.rights ||
        !['tann', 'mann'].includes(source.module) ||
        ![
          'www.cdc.gov',
          'www.nimh.nih.gov',
          'www.icmr.gov.in',
          'www.nhs.uk',
          'integration.asrm.org',
        ].includes(new URL(source.url).hostname)
      ) {
        throw new Error('Reference is ineligible');
      }
      const excerpt = readFileSync(new URL(file, root), 'utf8').trim();
      if (!excerpt || excerpt.length > 1200)
        throw new Error('Reference chunk is invalid');
      sources.set(source.id, { ...source, hosted: true, kind: 'author_note', excerpt });
      required.set(source.id, requires);
      add.run(source.id, source.module, terms, excerpt);
    }
    const search = db.prepare(
      'SELECT id,terms,excerpt FROM refs WHERE refs MATCH ? AND module=? ORDER BY bm25(refs,0,0,4,1) LIMIT 6',
    );
    return {
      count: sources.size,
      search(module, query) {
        const terms = words(query).slice(0, 20);
        if (terms.length < 2) return [];
        return search
          .all(terms.map((term) => '"' + term + '"').join(' OR '), module)
          .filter((row) => {
            const tags = new Set(words(row.terms));
            const overlap = terms.filter((term) => tags.has(term));
            const trigger = required.get(row.id);
            return (
              (!trigger.length || trigger.some((term) => terms.includes(term))) &&
              overlap.length >= 2 &&
              overlap.length / terms.length >= 0.25
            );
          })
          .slice(0, 2)
          .map((row) => sources.get(row.id));
      },
      close: () => db.close(),
    };
  } catch {
    db.close();
    return { count: 0, search: () => [], close() {} };
  }
}
