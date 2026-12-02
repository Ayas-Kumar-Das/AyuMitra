/** Offline integration checks for authentic local PDF bytes and browser navigation gates. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { readIndexedPdf } from '../src/knowledge/read-indexed-pdf.js';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath, digest } from '../src/knowledge/knowledge-db.js';
import { createLocalPdfDocuments } from '../src/knowledge/local-pdf-documents.js';
import { createLocalApi } from '../src/development/temporary-chat-api.js';

test('native Node PDF reader supports standalone and UTF-8 ZIP members and rejects invalid input', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ayu-pdf-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const bytes = Buffer.from('%PDF-1.7\nSynthetic PDF fixture only.');
  const path = join(directory, 'test.zip'),
    plain = join(directory, 'test.pdf');
  const archive = new AdmZip();
  archive.addFile('nested/clinical–test.pdf', bytes);
  archive.writeZip(path);
  writeFileSync(plain, bytes);
  assert.deepEqual(await readIndexedPdf({ path, member: 'nested/clinical–test.pdf' }), bytes);
  assert.deepEqual(await readIndexedPdf({ path: plain }), bytes);
  await assert.rejects(readIndexedPdf({ path, member: 'missing.pdf' }));
  writeFileSync(plain, 'not a PDF');
  await assert.rejects(readIndexedPdf({ path: plain }));
  await assert.rejects(readIndexedPdf({ path }, AbortSignal.abort()));
});

test(
  'local PDF navigation requires local cookie/origin and returns the indexed original',
  { skip: !existsSync(knowledgePath) },
  async (t) => {
    const db = new DatabaseSync(knowledgePath, { readOnly: true });
    const row = db
      .prepare("SELECT data FROM passages WHERE document='bulk-icmr-f823e37bfa6bbe2477fc' LIMIT 1")
      .get();
    db.close();
    if (!row) {
      t.skip('Prepared STW fixture unavailable');
      return;
    }
    const source = JSON.parse(row.data),
      documents = createLocalPdfDocuments();
    const api = createLocalApi({
      documents,
      env: {},
      retrieval: { count: 1, search: () => [source], close() {} },
      model: {
        provider: 'local',
        status: async () => ({ tann: true, mann: true }),
        generate: async () => ({
          text: 'Synthetic interface fixture only. [ref:' + source.id + ']',
          status: 'complete',
          language: 'en',
        }),
      },
    });
    const server = createServer((req, res) => api.handle(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      api.close();
      server.close();
    });
    const base = 'http://127.0.0.1:' + server.address().port + '/api/dev/ayu/';
    const route = 'documents/' + source.document + '/pdf';
    assert.equal((await fetch(base + route)).status, 401);
    const status = await fetch(base + 'status', { headers: { 'X-Ayu-Development': '1' } });
    const cookie = status.headers.get('set-cookie').split(';')[0];
    assert.equal(
      (await fetch(base + route, { headers: { Cookie: cookie, Origin: 'https://example.com' } }))
        .status,
      403,
    );
    assert.equal(
      (await fetch(base + route, { headers: { Cookie: cookie, 'Sec-Fetch-Site': 'cross-site' } }))
        .status,
      403,
    );
    assert.equal(
      (await fetch(base + 'documents/missing/pdf', { headers: { Cookie: cookie } })).status,
      404,
    );
    assert.equal(
      (await fetch(base + 'model-diagnostics', { headers: { Cookie: cookie } })).status,
      403,
    );
    const pdf = await fetch(base + route, { headers: { Cookie: cookie } });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get('content-type'), 'application/pdf');
    assert.equal(pdf.headers.get('content-disposition'), 'inline; filename="document.pdf"');
    assert.equal(pdf.headers.get('x-content-type-options'), 'nosniff');
    const bytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.equal(digest(bytes), source.sourceHash);
    assert.equal(documents.available('../.env'), false);
    const post = async (path, body) =>
      (
        await fetch(base + path, {
          method: 'POST',
          headers: { Cookie: cookie, 'X-Ayu-Development': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      ).json();
    const session = await post('sessions', { module: 'tann' });
    const reply = await post('sessions/' + session.id + '/messages', {
      text: 'Explain this fictional reference.',
    });
    assert.equal(reply.citations[0].documentId, source.document);
    assert.equal(reply.evidence.sources[0].documentId, source.document);
  },
);
