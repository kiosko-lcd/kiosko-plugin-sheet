/**
 * A sheet as the widgets see it: a header row of column names and the rows
 * under it, each cell a number, a text, a yes/no or empty. CSV (any of the
 * separators spreadsheets write) and .xlsx come to this; numbers written
 * the way people write them ("1.234,5 €", "12%", "$3,400") are read as
 * numbers.
 */

export type Cell = string | number | boolean | null;

export interface Table {
  columns: string[];
  rows: Cell[][];
  /** Rows the sheet had beyond the ones kept. */
  cut: number;
  /** The top left of the sheet as it is (before the header and `skipRows`), for cells named like `B2`. */
  cells: Cell[][];
}

/** Rows and columns kept at most: a panel shows a few; this is plenty to sum or rank. */
export const MAX_ROWS = 5_000;
export const MAX_COLUMNS = 60;

/** The part of the sheet kept for cells named like `B2` (A1 to BH1000): a dashboard tab's totals are up there. */
export const CELL_ROWS = 1_000;
export const CELL_COLUMNS = MAX_COLUMNS;
/** The last cell kept, as the spreadsheet names it. */
export const LAST_CELL = `${letters(CELL_COLUMNS - 1)}${CELL_ROWS}`;

/** The separator a CSV uses: the one of `,` `;` and tab that its first line has most of, outside quotes. */
export function delimiterOf(text: string): string {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && ch in counts) counts[ch]!++;
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]!;
  return n > 0 ? best : ',';
}

/** Rows of a CSV, and how many more it had past the ones kept. */
export type CsvRows = string[][] & { more?: number };

/** CSV to rows of text (RFC 4180: quotes, doubled quotes, line breaks inside quotes; a BOM and CRLF are fine). Past `maxRows`, rows are only counted. */
export function parseCsv(text: string, delimiter = delimiterOf(text), maxRows = MAX_ROWS + 50): CsvRows {
  const rows: CsvRows = [];
  let more = 0;
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = text.length;
  for (; i < n; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (rows.length < maxRows) {
        row.push(cell);
        rows.push(row);
      } else if (cell !== '' || row.length) more++;
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    if (rows.length < maxRows) {
      row.push(cell);
      rows.push(row);
    } else more++;
  }
  if (more) rows.more = more;
  return rows;
}

/** Spreadsheet column letters to an index (`A` → 0, `AB` → 27); -1 if they aren't letters. */
export function columnIndex(letters: string): number {
  if (!/^[A-Za-z]{1,3}$/.test(letters)) return -1;
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** `B7` → column 1, sheet row 7 (1-based, as the spreadsheet numbers them). */
export function cellRef(ref: string): { col: number; row: number } | undefined {
  const m = /^\s*\$?([A-Za-z]{1,3})\$?(\d{1,6})\s*$/.exec(ref);
  return m ? { col: columnIndex(m[1]!), row: Number(m[2]) } : undefined;
}

/** Currency codes taken around a number (`EUR 12`, `12 usd`), in any case. */
const CURRENCY_CODES = new Set('EUR USD GBP CHF JPY CNY RMB HKD TWD MXN ARS CLP COP PEN UYU BRL CAD AUD NZD SEK NOK DKK ISK PLN CZK HUF RON BGN TRY UAH RUB INR KRW SGD ZAR ILS'.split(' '));
/** Units taken after a number (`12 kg`, `3,5 h`), as written: `M` is not metres (nor millions). */
const UNITS = new Set(['%', '‰', '°', '°C', '°F', 'º', 'ºC', 'ºF', 'kg', 'g', 't', 'km', 'm', 'cm', 'mm', 'l', 'L', 'ml', 'mL', 'h', 'min', 's', 'ms', 'Wh', 'kWh', 'MWh', 'W', 'kW', 'KB', 'kB', 'MB', 'GB', 'TB', 'pt', 'pts', 'ud', 'uds', 'ud.', 'uds.', 'u', 'u.', 'x']);

/** What can go before a number: a currency sign (with a country's letters stuck to it: `US$`, `R$`) or a currency code. */
function strippedPrefix(s: string): string {
  const m = /^(?:[A-Z]{0,3}\p{Sc}|[A-Za-z]{3})(?=[\d+\-\u2212.,])/u.exec(s);
  if (!m) return s;
  return /\p{Sc}$/u.test(m[0]) || CURRENCY_CODES.has(m[0].toUpperCase()) ? s.slice(m[0].length) : s;
}

/** What can go after a number: a currency sign or code, %, or a unit. */
function strippedSuffix(s: string): string {
  const m = /(?<=[\d.,])[^\d.,]{1,4}\.?$/.exec(s);
  if (!m) return s;
  const w = m[0];
  return /^\p{Sc}$/u.test(w) || CURRENCY_CODES.has(w.toUpperCase()) || UNITS.has(w) ? s.slice(0, -w.length) : s;
}

/**
 * A text as a number, the way spreadsheets and people write them: `1234.5`,
 * `1,234.5`, `1.234,5`, `1 234,5`, `12%` (12), `-3`, `(3)` (−3), `€ 7,50`,
 * `7.50 €`, `US$ 3`, `EUR 12`, `12 kg`. Only currencies, % and units go
 * around it: `Aula 3`, `Jan 2025` or `ID-123` are texts. `decimal`: which
 * mark separates decimals when it can't be told (`1,234` is a thousand in
 * English and one point two in Spanish).
 */
export function toNumber(v: Cell, decimal: '.' | ',' = '.'): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  let s = v.trim();
  if (!s) return undefined;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Spaces (also the thin and no-break ones used as thousands), then a currency, unit or % on either side.
  s = strippedSuffix(strippedPrefix(s.replace(/[\s\u00a0\u202f'\u2019]/g, '')));
  if (s.startsWith('-') || s.startsWith('\u2212')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return undefined;
  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  let mark: '.' | ',' | '' = '';
  if (dots && commas) mark = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
  else if (dots > 1) mark = '';
  else if (commas > 1) mark = '';
  else if (dots === 1) mark = /^\d{1,3}\.\d{3}$/.test(s) && decimal === ',' ? '' : '.';
  else if (commas === 1) mark = /^\d{1,3},\d{3}$/.test(s) && decimal === '.' ? '' : ',';
  const other = mark === '.' ? ',' : mark === ',' ? '.' : '';
  let digits = s;
  if (mark) {
    // The other mark groups thousands: in threes only.
    const [whole, frac] = [s.slice(0, s.lastIndexOf(mark)), s.slice(s.lastIndexOf(mark) + 1)];
    if (other && whole.includes(other) && !new RegExp(`^\\d{1,3}(\\${other}\\d{3})+$`).test(whole)) return undefined;
    if (!frac || frac.includes(other || mark)) return undefined;
    digits = `${whole.split(other || '\u0000').join('')}.${frac}`;
  } else {
    const sep = dots ? '.' : commas ? ',' : '';
    if (sep && !new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(s)) return undefined;
    digits = sep ? s.split(sep).join('') : s;
  }
  const n = Number(digits);
  return Number.isFinite(n) ? (negative ? -n : n) : undefined;
}

/** A cell as text. */
export const textOf = (v: Cell): string => (v === null ? '' : typeof v === 'boolean' ? (v ? '✓' : '✗') : String(v));

/** Rows of cells to a table: the first non-empty row after `skipRows` names the columns; empty rows and trailing empty columns go. */
export function toTable(raw: (Cell | Date)[][] & { more?: number }, skipRows = 0): Table {
  const cells = raw.slice(0, CELL_ROWS).map((r) => Array.from({ length: Math.min(CELL_COLUMNS, r.length) }, (_, i) => normalize(r[i])));
  const blank = (r: (Cell | Date)[]) => r.every((c) => c === null || c === undefined || c === '');
  const rows = raw.slice(skipRows);
  while (rows.length && blank(rows[0]!)) rows.shift();
  const header = (rows.shift() ?? []).map(normalize);
  let width = Math.min(MAX_COLUMNS, Math.max(header.length, ...rows.slice(0, 200).map((r) => r.length)));
  // Columns with no name and nothing under them (the sheet's empty right side) go.
  while (width > 0 && textOf(header[width - 1] ?? null).trim() === '' && rows.every((r) => r[width - 1] === undefined || r[width - 1] === null || r[width - 1] === '')) width--;
  const columns = Array.from({ length: width }, (_, i) => textOf(header[i] ?? null).trim() || letters(i));
  const body = rows.filter((r) => !blank(r));
  return {
    columns,
    rows: body.slice(0, MAX_ROWS).map((r) => Array.from({ length: width }, (_, i) => normalize(r[i]))),
    cut: Math.max(0, body.length - MAX_ROWS) + (raw.more ?? 0),
    cells,
  };
}

const normalize = (v: Cell | Date | undefined): Cell => {
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return dateText(v);
  if (typeof v === 'string') return v.trim() === '' ? null : v.trim();
  return v;
};

/** A date of a spreadsheet as `YYYY-MM-DD` (and the time, when it has one). */
function dateText(d: Date): string {
  const iso = d.toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
}

/** The letters of a column index (0 → A). */
export function letters(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** A column by name (case and spaces aside) or by letters (`C`); -1 if none. */
export function findColumn(t: Pick<Table, 'columns'>, name: string): number {
  const want = name.trim().toLowerCase();
  if (!want) return -1;
  const byName = t.columns.findIndex((c) => c.trim().toLowerCase() === want);
  if (byName >= 0) return byName;
  const i = columnIndex(want);
  return i >= 0 && i < t.columns.length ? i : -1;
}

/** The first column most of whose cells are numbers (at least one); -1 if none. */
export function firstNumberColumn(t: Table, decimal: '.' | ','): number {
  return t.columns.findIndex((_, i) => {
    const filled = t.rows.filter((r) => r[i] !== null);
    return filled.length > 0 && filled.filter((r) => toNumber(r[i]!, decimal) !== undefined).length >= filled.length * 0.6;
  });
}

/** The first column with text that is not numbers; -1 if none. */
export function firstTextColumn(t: Table, decimal: '.' | ','): number {
  return t.columns.findIndex((_, i) => t.rows.some((r) => r[i] !== null && toNumber(r[i]!, decimal) === undefined));
}

/** Whether a cell named like `B2` is one of those kept (A1 to `LAST_CELL`). */
export function cellKept(ref: string): boolean {
  const r = cellRef(ref);
  return !!r && r.col >= 0 && r.col < CELL_COLUMNS && r.row >= 1 && r.row <= CELL_ROWS;
}

/** The cell named like `B2` (as the spreadsheet numbers rows: the first is 1), if the sheet has it. */
export function cellAt(t: Pick<Table, 'cells'>, ref: string): Cell | undefined {
  const r = cellRef(ref);
  if (!r || r.col < 0) return undefined;
  return t.cells[r.row - 1]?.[r.col] ?? undefined;
}
