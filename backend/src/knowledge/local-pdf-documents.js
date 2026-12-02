// Finds a source document behind an AyuTann citation in the local index. The development route
// uses the result to open the original document for the cited page.

/** Resolves indexed PDF IDs against preserved manifests, then reads the exact
 * local bytes with a bounded Node reader. Never accepts a client file path or writes
 * extracted files; original PDF fingerprints are verified before serving.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readIndexedPdf } from './read-indexed-pdf.js';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath, digest } from './knowledge-db.js';
import { ApiError } from '../routes/api-error.js';

const datasetRoot = fileURLToPath(new URL('../../datasets/', import.meta.url));
const backendRoot = fileURLToPath(new URL('../../', import.meta.url));
const load = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));

export function createLocalPdfDocuments({ indexPath = knowledgePath } = {}) {
  const originals = new Map();
  for (const name of ['icmr', 'clinical-resources']) {
    // The processed manifests stay outside Git and Vercel; without them there are simply no
    // local PDF originals to open (public source links still work).
    const path = resolve(datasetRoot, 'medical-knowledge/processed', name, 'manifest.json');
    if (!existsSync(path)) continue;
    const manifest = load(path);
    for (const doc of manifest.documents)
      originals.set(doc.sha256, {
        path: resolve(backendRoot, manifest.archive.path),
        member: (doc.archivePaths || doc.sourcePaths)[0],
      });
  }
  const references = resolve(datasetRoot, 'local-reference/documents.json');
  for (const doc of existsSync(references) ? load(references) : []) {
    if (doc.file && doc.sha256) originals.set(doc.sha256, { path: resolve(datasetRoot, doc.file) });
  }
  function location(id) {
    if (!/^[A-Za-z0-9_-]{1,140}$/.test(id) || !existsSync(indexPath)) return null;
    const db = new DatabaseSync(indexPath, { readOnly: true });
    let source;
    try {
      const row = db.prepare('SELECT data FROM passages WHERE document=? LIMIT 1').get(id);
      if (row) source = JSON.parse(row.data);
    } finally {
      db.close();
    }
    const original = source && originals.get(source.sourceHash);
    if (!original || !existsSync(original.path)) return null;
    const path = realpathSync(original.path);
    const within = relative(realpathSync(datasetRoot), path);
    if (within.startsWith('..') || isAbsolute(within)) return null;
    if (
      original.member &&
      (original.member.startsWith('/') || original.member.split(/[\\/]/).includes('..'))
    )
      return null;
    return { ...original, path, hash: source.sourceHash };
  }
  return {
    available: (id) => Boolean(location(id)),
    async read(id, signal) {
      const original = location(id);
      if (!original)
        throw new ApiError(404, 'document_not_found', 'The indexed local PDF is unavailable.');
      let bytes;
      try {
        bytes = await readIndexedPdf(
          original,
          AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]),
        );
      } catch {
        throw new ApiError(503, 'document_unavailable', 'The local PDF could not be read.');
      }
      if (digest(bytes) !== original.hash)
        throw new ApiError(
          409,
          'document_changed',
          'The local PDF fingerprint no longer matches its index.',
        );
      return bytes;
    },
  };
}
