/**
 * `sheet/table`: a few rows of a sheet as a table: the columns you choose
 * (or as many as fit), sorted by one of them if you like, numbers on the
 * right in the screen's language, and "+N more" for the rest.
 */
import { defineWidget, drawEmpty, drawMore, listLayout, listOptions, t, type Box, type Graphics } from '@kiosko/sdk';
import { cellText, inkReach, isYearColumn, numeric, type Ctx } from './draw.ts';
import { columnChoice } from './goal.ts';
import { L } from './i18n.ts';
import { demoColumn, demoTable } from './demo.ts';
import { sheetOf, TABLE, type SheetData } from './source.ts';
import { findColumn, textOf, toNumber, type Cell } from './table.ts';
import { W } from './words.ts';

export const orderOption = t.enum(['desc', 'asc'] as const, {
  default: 'desc',
  label: L('Order', 'Orden', 'Reihenfolge', '顺序', '順序'),
  labels: {
    desc: L('Largest first (Z to A)', 'De mayor a menor (Z a A)', 'Größte zuerst (Z bis A)', '从大到小（Z 到 A）', '從大到小（Z 到 A）'),
    asc: L('Smallest first (A to Z)', 'De menor a mayor (A a Z)', 'Kleinste zuerst (A bis Z)', '从小到大（A 到 Z）', '從小到大（A 到 Z）'),
  },
});

const options = t.object({
  columns: t.list(t.string({ choices: { source: TABLE, list: 'columns' } }), {
    label: L('Columns', 'Columnas', 'Spalten', '列', '欄'),
    help: L('By name or letter, in the order to show them. Empty: from the left, as many as fit.', 'Por nombre o letra, en el orden en que mostrarlas. Vacío: desde la izquierda, las que quepan.', 'Mit Namen oder Buchstaben, in der gewünschten Reihenfolge. Leer: von links, so viele passen.', '按列名或字母，按显示顺序。留空：从左边起，能放几列放几列。', '依欄名或字母，按顯示順序。留空：從左邊起，能放幾欄放幾欄。'),
  }),
  sortBy: columnChoice(L('Sort by', 'Ordenar por', 'Sortieren nach', '排序依据', '排序依據'), L('A column. Empty: as in the sheet.', 'Una columna. Vacío: como en la hoja.', 'Eine Spalte. Leer: wie in der Tabelle.', '某一列。留空：按表格原顺序。', '某一欄。留空：按試算表原順序。')),
  order: orderOption,
  ...listOptions(),
  decimals: t.integer({ default: 2, min: 0, max: 4, label: L('Decimals', 'Decimales', 'Nachkommastellen', '小数位数', '小數位數'), help: L('At most, for numbers.', 'Como mucho, en los números.', 'Höchstens, bei Zahlen.', '数字最多显示的位数。', '數字最多顯示的位數。') }),
});
type Opts = typeof options.default;

/** Compares two cells: numbers as numbers, the rest as text in the screen's language; empty ones last. */
export function compareCells(a: Cell, b: Cell, decimal: '.' | ',', collator: Intl.Collator): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const x = toNumber(a, decimal);
  const y = toNumber(b, decimal);
  if (x !== undefined && y !== undefined) return x - y;
  if (x !== undefined) return -1;
  if (y !== undefined) return 1;
  return collator.compare(textOf(a), textOf(b));
}

const collators = new Map<string, Intl.Collator>();
const collatorOf = (locale: string) => {
  let c = collators.get(locale);
  if (!c) {
    c = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    collators.set(locale, c);
  }
  return c;
};

/** The rows to show, sorted as asked (empty cells last either way). */
export function sortedRows(s: SheetData, sortBy: string, order: 'asc' | 'desc', locale: string): Cell[][] {
  const col = sortBy.trim() ? findColumn(s, sortBy) : -1;
  if (col < 0) return s.rows;
  const collator = collatorOf(locale);
  const sign = order === 'asc' ? 1 : -1;
  return [...s.rows].sort((a, b) => {
    if (a[col] === null || b[col] === null) return compareCells(a[col]!, b[col]!, s.decimal, collator);
    return sign * compareCells(a[col]!, b[col]!, s.decimal, collator);
  });
}

/** The columns asked for that the sheet has; none asked: all. */
export function shownColumns(s: SheetData, names: readonly string[]): number[] {
  const asked = names.map((n) => findColumn(s, n)).filter((i) => i >= 0);
  return asked.length ? [...new Set(asked)] : s.columns.map((_, i) => i);
}

const SPEC = { sizes: { 'one-line': { min: 24, max: 48 } } };
/** Blocks of rows side by side, at most, in a wide tile. */
const MAX_BLOCKS = 4;

type Column = { i: number; w: number; right: boolean };

/**
 * The table: the column names, a faint line, the rows. In a wide tile (a
 * bar) the rows go in blocks side by side, each with its column names,
 * when that makes the text bigger or shows more of them.
 */
function drawTable(g: Graphics, ctx: Ctx, s: SheetData, o: Opts, box: Box): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  const rows = sortedRows(s, o.sortBy, o.order, ctx.locale);
  if (!rows.length) return drawEmpty(g, ctx, ctx.t(W.noRows));
  const headH = Math.round(Math.max(12, Math.min(box.h * 0.12, Math.max(30, Math.min(box.h * 0.05, box.w * 0.04)))));
  const head = { size: Math.round(headH * 0.72), family: theme.fonts.sansBold, color: c.inkDim, smallCaps: true, tracking: 0.4 };
  const body = { y: box.y + headH + 2, h: box.h - headH - 2 };
  const wanted = shownColumns(s, o.columns);
  // The texts of the rows that can show at most (every block full of the smallest rows).
  const visible = rows.slice(0, MAX_BLOCKS * Math.ceil(body.h / SPEC.sizes['one-line'].min) + 1);
  const texts = new Map(wanted.map((i) => [i, visible.map((r) => cellText(r[i]!, ctx.locale, s.decimal, o.decimals, isYearColumn(s.columns[i]!)))]));
  // Each column's name, and its widest text per pixel of type: sized once, for every block and size.
  const ref = { size: 100, family: theme.fonts.sans, color: c.ink };
  const natural = wanted.map((i) => ({ i, head: kit.measureTracked(g, s.columns[i]!, head), cell: Math.max(0, ...texts.get(i)!.map((x) => kit.measureTracked(g, x, ref))) / 100 }));
  const widthAt = (ts: number) => natural.reduce((sum, col, k) => sum + Math.max(col.head, col.cell * ts) + (k ? Math.round(ts * 0.8) : 0), 0);
  // Room at each block's edges for how far the letters' ink can reach past them (a "T" or an "A"
  // before its start in some fonts): the names in small caps, the cells at the text's size.
  const names = wanted.map((i) => s.columns[i]!.toUpperCase()).join('');
  const cells = [...texts.values()].map((x) => x.join('')).join('');
  const edges = (ts: number) => {
    const a = inkReach(g, names, head.family, head.size);
    const b = inkReach(g, cells, theme.fonts.sans, ts);
    return { left: Math.max(a.left, b.left), right: Math.max(a.right, b.right), both: Math.max(a.left, b.left) + Math.max(a.right, b.right) };
  };
  // One block, or more side by side when all the columns still fit and the rows gain.
  const total = o.rows > 0 ? Math.min(o.rows, rows.length) : rows.length;
  const gap = Math.round(Math.max(12, box.w * 0.025));
  let n = 1;
  let plan = listLayout({ x: box.x, y: body.y, w: box.w, h: body.h }, rows.length, o, SPEC);
  for (let k = 2; k <= MAX_BLOCKS && k <= total; k++) {
    const w = (box.w - (k - 1) * gap) / k;
    const p = listLayout({ x: box.x, y: body.y, w, h: body.h }, Math.ceil(rows.length / k), { ...o, rows: o.rows > 0 ? Math.ceil(o.rows / k) : 0 }, SPEC);
    if (widthAt(p.textSize) > w - edges(p.textSize).both) break;
    const shown = Math.min(total, k * p.shown);
    const before = Math.min(total, n * plan.shown);
    if (shown > before || (shown === before && p.textSize > plan.textSize)) {
      n = k;
      plan = p;
    }
  }
  const blockW = (box.w - (n - 1) * gap) / n;
  // In tall rows, text a little smaller rather than a column less.
  let ts = plan.textSize;
  while (ts > 20 && widthAt(ts) > blockW - edges(ts).both) ts--;
  const font = { size: ts, family: theme.fonts.sans, color: c.ink };
  const ink = edges(ts);
  let shownAll = 0;
  for (let b = 0; b < n; b++) {
    const from = b * plan.shown;
    const part = rows.slice(from, Math.min(total, from + plan.shown));
    if (!part.length) break;
    shownAll += part.length;
    const x0 = box.x + b * (blockW + gap);
    const cols = fitColumns(g, ctx, s, wanted, part, (i) => texts.get(i)!.slice(from, from + part.length), blockW - ink.both, ts, head, font);
    // What the columns leave goes between them, so the table spans its block.
    const colGap = Math.round(ts * 0.8);
    const used = cols.reduce((sum, col) => sum + col.w + colGap, -colGap);
    const spare = cols.length > 1 ? Math.max(0, blockW - ink.both - used) / (cols.length - 1) : 0;
    let x = x0 + ink.left;
    for (const col of cols) {
      const name = kit.truncate(g, s.columns[col.i]!, col.w, head);
      kit.drawTracked(g, name, col.right ? x + col.w : x, box.y + head.size, { ...head, ...(col.right ? { align: 'right' as const } : {}) });
      texts.get(col.i)!.slice(from, from + part.length).forEach((text, r) => {
        const row = plan.rows[r]!;
        const y = row.y + (row.h + ts * 0.7) / 2;
        kit.drawTracked(g, kit.truncate(g, text, col.w, font), col.right ? x + col.w : x, y, { ...font, ...(col.right ? { align: 'right' as const } : {}) });
      });
      x += col.w + colGap + spare;
    }
    // A faint line under the names.
    g.save();
    g.fillStyle = c.inkFaint;
    g.globalAlpha = 0.6;
    g.fillRect(x0, box.y + headH, blockW, 1);
    g.restore();
  }
  const hidden = rows.length - shownAll + s.cut;
  if (plan.more) drawMore(g, ctx, { hidden, more: { ...plan.more, x: box.x + (n - 1) * (blockW + gap), w: blockW } });
}

/** The columns that fit in `w`, each as wide as its widest text; text columns give up room first. */
function fitColumns(g: Graphics, ctx: Ctx, s: SheetData, wanted: number[], part: Cell[][], textsOf: (i: number) => string[], w: number, ts: number, head: Parameters<Ctx['kit']['measureTracked']>[2], font: Parameters<Ctx['kit']['measureTracked']>[2]): Column[] {
  const { kit } = ctx;
  const gap = Math.round(ts * 0.8);
  const cols: Column[] = [];
  let used = 0;
  for (const i of wanted) {
    const want = Math.max(kit.measureTracked(g, s.columns[i]!, head), ...textsOf(i).map((x) => kit.measureTracked(g, x, font)));
    const cw = Math.min(want, w * 0.6);
    const min = Math.min(want, ts * 3);
    if (cols.length && used + gap + min > w) break;
    cols.push({ i, w: cw, right: numeric(part.map((r) => r[i]!), s.decimal) });
    used += (cols.length > 1 ? gap : 0) + cw;
  }
  let over = used - w;
  for (const col of [...cols].sort((a, b) => Number(a.right) - Number(b.right) || b.w - a.w)) {
    if (over <= 0) break;
    const give = Math.min(over, col.w - Math.min(col.w, ts * 3));
    col.w -= give;
    over -= give;
  }
  return cols;
}

export const table = defineWidget({
  id: 'table',
  name: L('Table', 'Tabla', 'Tabelle', '表格', '表格'),
  description: L(
    'A few rows of a sheet: the columns you choose or as many as fit, sorted by one of them if you like, numbers in your language, and how many more there are.',
    'Unas filas de una hoja: las columnas que elijas o las que quepan, ordenadas por una de ellas si quieres, los números en tu idioma, y cuántas más hay.',
    'Ein paar Zeilen einer Tabelle: die gewählten Spalten oder so viele passen, nach Wunsch nach einer sortiert, Zahlen in deiner Sprache, und wie viele es noch gibt.',
    '表格中的几行：选定的列或能放下的列，可按某一列排序，数字按你的语言显示，并注明还有多少行。',
    '試算表中的幾列：選定的欄或能放下的欄，可按某一欄排序，數字依你的語言顯示，並註明還有多少列。',
  ),
  icon: 'table',
  category: 'productivity',
  tags: ['sheet', 'spreadsheet', 'google sheets', 'excel', 'csv', 'table'],
  size: { min: { w: 200, h: 120 }, preferred: { w: 480, h: 280 } },
  options,
  sources: [TABLE],
  redraw: 'never',
  empty: ({ sources }) => !sheetOf(sources)?.rows.length,
  render(g, ctx) {
    const s = sheetOf(ctx.sources);
    if (s) drawTable(g, ctx, s, ctx.options, ctx.box);
  },
  demo: ({ now, locale }) => ({ options: { columns: [demoColumn('team', locale), demoColumn('runners', locale), demoColumn('km', locale), demoColumn('raised', locale)], sortBy: demoColumn('km', locale) }, sources: { [TABLE]: demoTable(now, locale) } }),
});
