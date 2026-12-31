import { describe, expect, it } from 'vitest';
import { parseApkgBytes } from './apkg-importer.js';
import { deflateRawBytes } from './zip-reader.js';

interface ZipSpec {
  name: string;
  data: Uint8Array;
  method: 0 | 8;
}

const ENCODER = new TextEncoder();

function buildZipArchive(entries: ZipSpec[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = ENCODER.encode(entry.name);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(localHeader.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(8, entry.method, true);
    ldv.setUint32(18, entry.data.length, true);
    ldv.setUint32(22, entry.data.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cdHeader.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, entry.method, true);
    cdv.setUint32(20, entry.data.length, true);
    cdv.setUint32(24, entry.data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    cdHeader.set(nameBytes, 46);

    localParts.push(localHeader, entry.data);
    cdParts.push(cdHeader);
    offset += localHeader.length + entry.data.length;
  }

  const cdSize = cdParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, cdSize, true);
  edv.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let ptr = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, ptr);
    ptr += part.length;
  }
  return out;
}

function encodeVarint(numValue: number): number[] {
  if (numValue < 128) return [numValue];
  const bytes: number[] = [];
  let accum = numValue;
  bytes.unshift(accum & 0x7f);
  accum = Math.floor(accum / 128);
  while (accum > 0) {
    bytes.unshift((accum & 0x7f) | 0x80);
    accum = Math.floor(accum / 128);
  }
  return bytes;
}

function encodeRecord(cols: Array<string | number>): Uint8Array {
  const serials: number[] = [];
  const bodies: Uint8Array[] = [];
  for (const col of cols) {
    if (typeof col === 'number') {
      serials.push(1);
      bodies.push(new Uint8Array([col & 0xff]));
    } else {
      const b = ENCODER.encode(col);
      serials.push(...encodeVarint(b.length * 2 + 13));
      bodies.push(b);
    }
  }
  const hdrLen = encodeVarint(1 + serials.length).length + serials.length;
  const hdr = new Uint8Array([...encodeVarint(hdrLen), ...serials]);
  const totalLen = hdr.length + bodies.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(totalLen);
  out.set(hdr, 0);
  let pos = hdr.length;
  for (const b of bodies) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}

function writeLeafPage(
  db: Uint8Array,
  pageNum: number,
  pageSize: number,
  rows: Array<{ rowid: number; cols: Array<string | number> }>
): void {
  const pageOffset = (pageNum - 1) * pageSize;
  const hdrOffset = pageNum === 1 ? 100 : 0;
  const dv = new DataView(db.buffer, db.byteOffset, db.byteLength);
  let cellCursor = pageSize;
  const cellOffsets: number[] = [];

  for (const row of rows) {
    const rec = encodeRecord(row.cols);
    const cellHdr = new Uint8Array([...encodeVarint(rec.length), ...encodeVarint(row.rowid)]);
    const cellSize = cellHdr.length + rec.length;
    cellCursor -= cellSize;
    db.set(cellHdr, pageOffset + cellCursor);
    db.set(rec, pageOffset + cellCursor + cellHdr.length);
    cellOffsets.push(cellCursor);
  }

  db[pageOffset + hdrOffset] = 0x0d;
  dv.setUint16(pageOffset + hdrOffset + 3, rows.length, false);
  dv.setUint16(pageOffset + hdrOffset + 5, cellCursor, false);
  for (let i = 0; i < cellOffsets.length; i++) {
    dv.setUint16(pageOffset + hdrOffset + 8 + i * 2, cellOffsets[i], false);
  }
}

function createSampleAnkiSqlite(): Uint8Array {
  const pageSize = 4096;
  const db = new Uint8Array(pageSize * 3);
  const dv = new DataView(db.buffer);
  db.set(ENCODER.encode('SQLite format 3\0'), 0);
  dv.setUint16(16, pageSize, false);

  writeLeafPage(db, 1, pageSize, [
    { rowid: 1, cols: ['table', 'col', 'col', 2, 'CREATE TABLE col (id INT, decks TEXT)'] },
    { rowid: 2, cols: ['table', 'notes', 'notes', 3, 'CREATE TABLE notes (id INT, guid TEXT, mid INT, mod INT, usn INT, tags TEXT, flds TEXT)'] },
  ]);

  const decksJson = JSON.stringify({ '1': { id: 1, name: 'Default' }, '42': { id: 42, name: 'Fluid Mechanics' } });
  writeLeafPage(db, 2, pageSize, [
    { rowid: 1, cols: [1, decksJson] },
  ]);

  writeLeafPage(db, 3, pageSize, [
    { rowid: 1, cols: [1, 'g1', 100, 0, -1, 'thermo gas', 'Ideal Gas Law for \\(n\\) moles\x1f[latex]PV = nRT[/latex]'] },
    { rowid: 2, cols: [2, 'g2', 100, 0, -1, 'mach', 'Mach number <br>ratio\x1f\\(M = \\frac{V}{a}\\)'] },
    { rowid: 3, cols: [3, 'g3', 100, 0, -1, 'const', 'Gravity\x1f9.81 m/s^2'] },
  ]);

  return db;
}

describe('Anki .apkg importer (#34)', () => {
  it('extracts SQLite notes, deck title, math delimiters, and checker types from compressed .apkg', async () => {
    const sqliteBytes = createSampleAnkiSqlite();
    const compressedDb = await deflateRawBytes(sqliteBytes);
    const archive = buildZipArchive([
      { name: 'collection.anki21', data: compressedDb, method: 8 },
    ]);

    const result = await parseApkgBytes(archive);
    expect(result.format).toBe('apkg');
    expect(result.setTitle).toBe('Fluid Mechanics');
    expect(result.cards).toHaveLength(3);
    expect(result.cards[0].prompt).toBe('Ideal Gas Law for $n$ moles');
    expect(result.cards[0].latexAnswer).toBe('PV = nRT');
    expect(result.cards[0].checker).toBe('math');
    expect(result.cards[1].prompt).toBe('Mach number ratio');
    expect(result.cards[1].latexAnswer).toBe(String.raw`M = \frac{V}{a}`);
    expect(result.cards[2].checker).toBe('numeric');
  });

  it('gives an actionable error when an archive contains only Anki 23 zstd collection.anki21b', async () => {
    const archive = buildZipArchive([
      { name: 'collection.anki21b', data: new Uint8Array([1, 2, 3]), method: 0 },
    ]);
    await expect(parseApkgBytes(archive)).rejects.toThrow(/Support older Anki versions/);
  });
});
