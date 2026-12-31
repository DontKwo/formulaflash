export type SqlValue = null | number | bigint | string | Uint8Array;

interface SqliteMeta {
  bytes: Uint8Array;
  view: DataView;
  pageSize: number;
  usableSize: number;
}

const SQLITE_MAGIC = 'SQLite format 3\0';
const UTF8_DECODER = new TextDecoder('utf-8');

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let result = 0;
  for (let i = 0; i < 8; i++) {
    const byte = bytes[offset + i] ?? 0;
    if ((byte & 0x80) === 0) {
      return { value: result * 128 + byte, next: offset + i + 1 };
    }
    result = result * 128 + (byte & 0x7f);
  }
  const last = bytes[offset + 8] ?? 0;
  return { value: result * 256 + last, next: offset + 9 };
}

function readSignedIntBe(bytes: Uint8Array, offset: number, size: number): number {
  let accum = bytes[offset] & 0x80 ? -1 : 0;
  for (let i = 0; i < size; i++) {
    accum = accum * 256 + bytes[offset + i];
  }
  return accum;
}

function readSerialValue(bytes: Uint8Array, offset: number, serialType: number): { val: SqlValue; len: number } {
  if (serialType === 0) return { val: null, len: 0 };
  if (serialType === 1) return { val: readSignedIntBe(bytes, offset, 1), len: 1 };
  if (serialType === 2) return { val: readSignedIntBe(bytes, offset, 2), len: 2 };
  if (serialType === 3) return { val: readSignedIntBe(bytes, offset, 3), len: 3 };
  if (serialType === 4) return { val: readSignedIntBe(bytes, offset, 4), len: 4 };
  if (serialType === 5) return { val: readSignedIntBe(bytes, offset, 6), len: 6 };
  if (serialType === 6) return { val: readSignedIntBe(bytes, offset, 8), len: 8 };
  if (serialType === 7) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
    return { val: dv.getFloat64(0, false), len: 8 };
  }
  if (serialType === 8) return { val: 0, len: 0 };
  if (serialType === 9) return { val: 1, len: 0 };
  if (serialType >= 12) {
    const len = serialType % 2 === 0 ? (serialType - 12) / 2 : (serialType - 13) / 2;
    const slice = bytes.subarray(offset, offset + len);
    return {
      val: serialType % 2 === 0 ? slice.slice() : UTF8_DECODER.decode(slice),
      len,
    };
  }
  return { val: null, len: 0 };
}

function parseRecordPayload(payload: Uint8Array): SqlValue[] {
  const hdr = readVarint(payload, 0);
  const headerEnd = hdr.value;
  const serialTypes: number[] = [];
  let cursor = hdr.next;
  while (cursor < headerEnd && cursor < payload.length) {
    const col = readVarint(payload, cursor);
    serialTypes.push(col.value);
    cursor = col.next;
  }
  let bodyOffset = headerEnd;
  const row: SqlValue[] = [];
  for (const st of serialTypes) {
    const decoded = readSerialValue(payload, bodyOffset, st);
    row.push(decoded.val);
    bodyOffset += decoded.len;
  }
  return row;
}

function readCellPayload(meta: SqliteMeta, cellOffset: number): { payload: Uint8Array; consumed: boolean } {
  const sizeInfo = readVarint(meta.bytes, cellOffset);
  const payloadSize = sizeInfo.value;
  const rowidInfo = readVarint(meta.bytes, sizeInfo.next);
  const dataStart = rowidInfo.next;
  const maxLocal = meta.usableSize - 35;

  if (payloadSize <= maxLocal) {
    return { payload: meta.bytes.subarray(dataStart, dataStart + payloadSize), consumed: true };
  }

  const minLocal = Math.floor(((meta.usableSize - 12) * 32) / 255) - 23;
  const excess = minLocal + ((payloadSize - minLocal) % (meta.usableSize - 4));
  const localSize = excess <= maxLocal ? excess : minLocal;

  const full = new Uint8Array(payloadSize);
  full.set(meta.bytes.subarray(dataStart, dataStart + localSize), 0);
  let written = localSize;
  let overflowPage = meta.view.getUint32(dataStart + localSize, false);
  const seenPages = new Set<number>();

  while (overflowPage > 0 && written < payloadSize && !seenPages.has(overflowPage)) {
    seenPages.add(overflowPage);
    const pgStart = (overflowPage - 1) * meta.pageSize;
    if (pgStart + 4 > meta.bytes.length) break;
    overflowPage = meta.view.getUint32(pgStart, false);
    const take = Math.min(payloadSize - written, meta.usableSize - 4);
    full.set(meta.bytes.subarray(pgStart + 4, pgStart + 4 + take), written);
    written += take;
  }

  return { payload: full, consumed: true };
}

function readTablePageRows(meta: SqliteMeta, pageNum: number, rows: SqlValue[][], visited: Set<number>): void {
  if (pageNum < 1 || visited.has(pageNum)) return;
  visited.add(pageNum);

  const pageOffset = (pageNum - 1) * meta.pageSize;
  const btreeOffset = pageNum === 1 ? pageOffset + 100 : pageOffset;
  if (btreeOffset + 8 > meta.bytes.length) return;

  const pageType = meta.bytes[btreeOffset];
  const cellCount = meta.view.getUint16(btreeOffset + 3, false);
  const headerSize = pageType === 0x05 ? 12 : 8;
  const ptrArrayStart = btreeOffset + headerSize;

  if (pageType === 0x05) {
    for (let i = 0; i < cellCount; i++) {
      const cellOff = pageOffset + meta.view.getUint16(ptrArrayStart + i * 2, false);
      const childPage = meta.view.getUint32(cellOff, false);
      readTablePageRows(meta, childPage, rows, visited);
    }
    const rightMost = meta.view.getUint32(btreeOffset + 8, false);
    readTablePageRows(meta, rightMost, rows, visited);
    return;
  }

  if (pageType === 0x0d) {
    for (let i = 0; i < cellCount; i++) {
      const cellOff = pageOffset + meta.view.getUint16(ptrArrayStart + i * 2, false);
      const { payload } = readCellPayload(meta, cellOff);
      rows.push(parseRecordPayload(payload));
    }
  }
}

export function readSqliteTableRows(dbBytes: Uint8Array, tableName: string): SqlValue[][] {
  if (dbBytes.length < 100 || UTF8_DECODER.decode(dbBytes.subarray(0, 16)) !== SQLITE_MAGIC) {
    throw new Error('Invalid SQLite 3 database header');
  }
  const view = new DataView(dbBytes.buffer, dbBytes.byteOffset, dbBytes.byteLength);
  const rawPageSize = view.getUint16(16, false);
  const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
  const reserved = dbBytes[20] ?? 0;
  const meta: SqliteMeta = { bytes: dbBytes, view, pageSize, usableSize: pageSize - reserved };

  const schemaRows: SqlValue[][] = [];
  readTablePageRows(meta, 1, schemaRows, new Set<number>());

  let rootPage = 0;
  for (const row of schemaRows) {
    if (row[0] === 'table' && row[1] === tableName && typeof row[3] === 'number') {
      rootPage = row[3];
      break;
    }
  }
  if (rootPage <= 0) {
    return [];
  }

  const tableRows: SqlValue[][] = [];
  readTablePageRows(meta, rootPage, tableRows, new Set<number>());
  return tableRows;
}
