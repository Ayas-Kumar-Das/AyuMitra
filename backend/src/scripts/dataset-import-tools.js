// Provides reusable CSV, JSON, archive and temporary-file helpers for dataset import tooling.

import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { compose } from 'node:stream';
import AdmZip from 'adm-zip';
import { parse } from 'csv-parse';

export async function* streamCsv(filePath, { requiredHeaders = [] } = {}) {
  let foundHeaders = false;
  const parser = parse({
    bom: true,
    skip_empty_lines: true,
    columns(headers) {
      if (
        headers.some((header) => !header.trim()) ||
        new Set(headers).size !== headers.length
      ) {
        throw new Error('CSV headers must be non-empty and unique.');
      }
      if (requiredHeaders.some((header) => !headers.includes(header))) {
        throw new Error('CSV is missing one or more expected columns.');
      }
      foundHeaders = true;
      return headers;
    },
  });

  yield* compose(createReadStream(filePath), parser);
  if (!foundHeaders) throw new Error('CSV has no header row.');
}

// Use this helper for JSON files small enough to fit in memory.
export async function loadJson(filePath, { validate = () => true } = {}) {
  const contents = await readFile(filePath, 'utf8');
  let data;
  try {
    data = JSON.parse(contents.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('File does not contain valid JSON.');
  }
  if (!validate(data)) throw new Error('JSON does not match the expected structure.');
  return data;
}

// Extract one known file to a path chosen by the caller. ZIP paths never decide
// where the file is written, and existing files are protected from overwrites.
export async function extractZipFile(zipPath, entryName, outputPath) {
  const entry = new AdmZip(zipPath).getEntry(entryName);
  if (!entry || entry.isDirectory)
    throw new Error('Requested file is missing from the ZIP.');
  await writeFile(outputPath, entry.getData(), { flag: 'wx' });
  return outputPath;
}

export async function withTempDirectory(work) {
  const tempRoot = await realpath(tmpdir());
  const prefix = 'ayumitra-dataset-';
  const folder = await mkdtemp(join(tempRoot, prefix));
  if (dirname(folder) !== tempRoot || !basename(folder).startsWith(prefix)) {
    throw new Error('Unexpected temporary directory path.');
  }
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

// Log lifecycle events and counts only. Never pass source records or error bodies.
export function logImport(event, { processed = 0, rejected = 0 } = {}) {
  if (!['started', 'completed', 'failed'].includes(event)) {
    throw new Error('Unknown import event.');
  }
  if (
    ![processed, rejected].every((count) => Number.isSafeInteger(count) && count >= 0)
  ) {
    throw new Error('Import counts must be non-negative integers.');
  }
  console.log(JSON.stringify({ event, processed, rejected }));
}
