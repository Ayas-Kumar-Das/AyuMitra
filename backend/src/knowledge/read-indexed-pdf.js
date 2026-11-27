// Reads an indexed source document from disk or an archive so an AyuTann citation can open the
// original file. The local document route calls it when the user follows a reference link.

/** Reads one PDF or ZIP entry with Node filesystem/zlib APIs and bounded memory.
 * ZIP central-directory lookup avoids loading the entire clinical archive.
 * No extraction, Python process or writes occur. ZIP64/encrypted formats fail closed.
 */
import { open } from 'node:fs/promises';
import { inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';

const inflate = promisify(inflateRaw),
  limit = 40_000_000;
export async function readIndexedPdf({ path, member }, signal) {
  const file = await open(path, 'r');
  try {
    const size = (await file.stat()).size;
    async function read(position, length) {
      signal?.throwIfAborted();
      if (position < 0 || length < 0 || position + length > size)
        throw new Error('Invalid PDF archive offsets');
      const bytes = Buffer.alloc(length);
      let offset = 0;
      while (offset < length) {
        signal?.throwIfAborted();
        const result = await file.read(bytes, offset, length - offset, position + offset);
        if (!result.bytesRead) throw new Error('Incomplete PDF read');
        offset += result.bytesRead;
      }
      return bytes;
    }
    let bytes;
    if (!member) {
      if (size > limit) throw new Error('Oversized PDF');
      bytes = await read(0, size);
    } else {
      const tail = await read(Math.max(0, size - 65557), Math.min(size, 65557));
      let end = -1;
      for (let i = tail.length - 22; i >= 0; i--)
        if (
          tail.readUInt32LE(i) === 0x06054b50 &&
          i + 22 + tail.readUInt16LE(i + 20) === tail.length
        ) {
          end = i;
          break;
        }
      if (end < 0) throw new Error('Invalid ZIP directory');
      const entries = tail.readUInt16LE(end + 10),
        length = tail.readUInt32LE(end + 12),
        position = tail.readUInt32LE(end + 16);
      if (
        entries === 65535 ||
        length === 0xffffffff ||
        position === 0xffffffff ||
        length > 8_000_000 ||
        tail.readUInt16LE(end + 4) ||
        tail.readUInt16LE(end + 6)
      )
        throw new Error('Unsupported ZIP64 or multipart archive');
      const directory = await read(position, length);
      let offset = 0,
        found;
      for (let i = 0; i < entries; i++) {
        if (
          offset + 46 > directory.length ||
          directory.readUInt32LE(offset) !== 0x02014b50
        )
          throw new Error('Invalid ZIP entry');
        const nameLength = directory.readUInt16LE(offset + 28),
          extraLength = directory.readUInt16LE(offset + 30),
          commentLength = directory.readUInt16LE(offset + 32);
        if (offset + 46 + nameLength + extraLength + commentLength > directory.length)
          throw new Error('Invalid ZIP entry length');
        if (
          directory.subarray(offset + 46, offset + 46 + nameLength).toString('utf8') ===
          member
        ) {
          found = {
            flags: directory.readUInt16LE(offset + 8),
            method: directory.readUInt16LE(offset + 10),
            compressed: directory.readUInt32LE(offset + 20),
            uncompressed: directory.readUInt32LE(offset + 24),
            local: directory.readUInt32LE(offset + 42),
          };
          break;
        }
        offset += 46 + nameLength + extraLength + commentLength;
      }
      if (
        !found ||
        found.flags & 1 ||
        found.compressed > limit ||
        found.uncompressed > limit ||
        ![0, 8].includes(found.method)
      )
        throw new Error('Unsupported, missing or oversized PDF member');
      const header = await read(found.local, 30);
      if (header.readUInt32LE(0) !== 0x04034b50)
        throw new Error('Invalid ZIP local header');
      const start = found.local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
      if (start + found.compressed > position)
        throw new Error('Invalid ZIP member bounds');
      const packed = await read(start, found.compressed);
      bytes =
        found.method === 0 ? packed : await inflate(packed, { maxOutputLength: limit });
      if (bytes.length !== found.uncompressed)
        throw new Error('Incomplete decompressed PDF');
    }
    signal?.throwIfAborted();
    if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Not a PDF');
    return bytes;
  } finally {
    await file.close();
  }
}
