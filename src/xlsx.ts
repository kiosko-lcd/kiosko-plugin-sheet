/**
 * An Excel workbook (.xlsx) as rows of cells, with read-excel-file (MIT,
 * https://gitlab.com/catamphetamine/read-excel-file), single-threaded and
 * from memory: no worker, no temporary file.
 */
import { readSheet } from 'read-excel-file/universal-single-thread';
import type { Cell } from './table.ts';

/** Whether bytes are a zip (an .xlsx is one): `PK\x03\x04`. */
export const isXlsx = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/** The rows of a sheet (by name; empty: the first). */
export async function readXlsx(bytes: Uint8Array, sheet = ''): Promise<(Cell | Date)[][]> {
  const rows = await (sheet.trim() ? readSheet(bytes, sheet.trim()) : readSheet(bytes));
  return rows as (Cell | Date)[][];
}
