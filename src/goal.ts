/**
 * `sheet/goal`: one number of a sheet, big, and how far it is from a goal:
 * sales against the month's target, savings against what's needed, spend
 * against a budget. The number is a cell (`B2`, a total the sheet works out)
 * or the last, the sum, the average… of a column.
 */
import { defineWidget, t, type Box, type Graphics } from '@kiosko/sdk';
import { drawFitted, formatNumber, fill, overhang, withUnit, type Ctx } from './draw.ts';
import { L } from './i18n.ts';
import { demoColumn, demoTable } from './demo.ts';
import { sheetOf, TABLE, type SheetData } from './source.ts';
import { cellAt, cellKept, cellRef, findColumn, firstNumberColumn, LAST_CELL, toNumber } from './table.ts';
import { PICKS, W, type Pick } from './words.ts';

export const unitOptions = {
  prefix: t.string({ maxLength: 6, placeholder: '$', label: L('Before the number', 'Antes del número', 'Vor der Zahl', '数字前', '數字前'), help: L('A currency: $, £.', 'Una moneda: $, £.', 'Eine Währung: $, £.', '货币符号：$、£。', '貨幣符號：$、£。') }),
  suffix: t.string({ maxLength: 10, placeholder: ' €', label: L('After the number', 'Después del número', 'Nach der Zahl', '数字后', '數字後'), help: L('A unit, with a space if it goes apart: “ €”, “ km”, “%”.', 'Una unidad, con un espacio si va separada: « €», « km», «%».', 'Eine Einheit, mit Leerzeichen, wenn sie getrennt steht: „ €“, „ km“, „%“.', '单位，如需分开请加空格：“ €”、“ km”、“%”。', '單位，如需分開請加空格：「 €」、「 km」、「%」。') }),
  decimals: t.integer({ default: 0, min: 0, max: 4, label: L('Decimals', 'Decimales', 'Nachkommastellen', '小数位数', '小數位數') }),
};

export const columnChoice = (label: ReturnType<typeof L>, help: ReturnType<typeof L>) =>
  t.string({ choices: { source: TABLE, list: 'columns' }, label, help });

const options = t.object({
  cell: t.string({
    maxLength: 8,
    placeholder: 'B2',
    label: L('Cell', 'Celda', 'Zelle', '单元格', '儲存格'),
    help: L(
      'A cell by its name, like B2: a total the sheet works out. Empty: a value of the column below.',
      'Una celda por su nombre, como B2: un total que calcula la hoja. Vacío: un valor de la columna de abajo.',
      'Eine Zelle mit ihrem Namen, etwa B2: eine Summe, die die Tabelle berechnet. Leer: ein Wert der Spalte unten.',
      '按名称指定单元格，如 B2：表格算出的合计。留空：取下面那一列的值。',
      '依名稱指定儲存格，如 B2：試算表算出的合計。留空：取下面那一欄的值。',
    ),
  }),
  column: columnChoice(L('Column', 'Columna', 'Spalte', '列', '欄'), L('By its name or its letter. Empty: the first with numbers.', 'Por su nombre o su letra. Vacío: la primera con números.', 'Mit Namen oder Buchstaben. Leer: die erste mit Zahlen.', '列名或列字母。留空：第一个有数字的列。', '欄名或欄字母。留空：第一個有數字的欄。')),
  pick: t.enum(Object.keys(PICKS) as [Pick, ...Pick[]], { default: 'last', label: L('Which value of it', 'Qué valor de ella', 'Welcher Wert daraus', '取该列的', '取該欄的'), labels: PICKS }),
  goal: t.number({ label: L('Goal', 'Objetivo', 'Ziel', '目标', '目標'), help: L('0: none.', '0: ninguno.', '0: keins.', '0：不设目标。', '0：不設目標。') }),
  goalCell: t.string({ maxLength: 8, placeholder: 'C2', advanced: true, label: L('Goal from a cell', 'Objetivo de una celda', 'Ziel aus einer Zelle', '目标取自单元格', '目標取自儲存格'), help: L('Instead of the number above: a cell like C2.', 'En vez del número de arriba: una celda como C2.', 'Statt der Zahl oben: eine Zelle wie C2.', '代替上面的数字：如 C2 的单元格。', '代替上面的數字：如 C2 的儲存格。') }),
  goalIs: t.enum(['target', 'limit'] as const, {
    default: 'target',
    label: L('The goal is', 'El objetivo es', 'Das Ziel ist', '目标类型', '目標類型'),
    labels: {
      target: L('A target to reach (sales, savings)', 'Una meta que alcanzar (ventas, ahorro)', 'Ein Ziel zum Erreichen (Umsatz, Ersparnis)', '要达到的目标（销售额、储蓄）', '要達到的目標（銷售額、儲蓄）'),
      limit: L('A limit to stay under (a budget)', 'Un límite que no pasar (un presupuesto)', 'Eine Grenze, unter der man bleibt (ein Budget)', '不要超过的上限（预算）', '不要超過的上限（預算）'),
    },
  }),
  label: t.string({ maxLength: 40, label: L('Label', 'Etiqueta', 'Beschriftung', '标签', '標籤'), help: L('Empty: the column’s name.', 'Vacío: el nombre de la columna.', 'Leer: der Name der Spalte.', '留空：列名。', '留空：欄名。') }),
  ...unitOptions,
});
type Opts = typeof options.default;

export interface GoalValue {
  value?: number;
  goal?: number;
  label: string;
  /** Why there is no number. */
  /** Where the number should have been; `outside`: a cell past the part of the sheet kept (A1 to BH1000). */
  missing?: { where: string; outside?: boolean };
}

/** The number, its goal and its label, from the sheet and the options. */
export function goalValue(s: SheetData, o: Opts): GoalValue {
  const goalCell = o.goalCell.trim() ? toNumber(cellAt(s, o.goalCell) ?? null, s.decimal) : undefined;
  const goal = goalCell ?? (o.goal > 0 || o.goal < 0 ? o.goal : undefined);
  const base = { ...(goal !== undefined && goal !== 0 ? { goal } : {}) };
  // A cell past the part of the sheet kept says so, rather than "no number".
  for (const ref of [o.cell, o.goalCell].map((c) => c.trim().toUpperCase())) {
    if (ref && cellRef(ref) && !cellKept(ref)) return { label: o.label.trim() || ref, missing: { where: ref, outside: true } };
  }
  if (o.cell.trim()) {
    const ref = o.cell.trim().toUpperCase();
    const value = toNumber(cellAt(s, ref) ?? null, s.decimal);
    return value === undefined ? { ...base, label: o.label.trim() || ref, missing: { where: ref } } : { ...base, value, label: o.label.trim() };
  }
  const col = o.column.trim() ? findColumn(s, o.column) : firstNumberColumn(s, s.decimal);
  const name = col >= 0 ? s.columns[col]! : o.column.trim();
  const label = o.label.trim() || name;
  if (col < 0) return { ...base, label, missing: { where: name || '—' } };
  const nums = s.rows.map((r) => toNumber(r[col]!, s.decimal)).filter((n): n is number => n !== undefined);
  if (!nums.length) return { ...base, label, missing: { where: name } };
  const value =
    o.pick === 'first' ? nums[0]!
    : o.pick === 'sum' ? nums.reduce((a, b) => a + b, 0)
    : o.pick === 'average' ? nums.reduce((a, b) => a + b, 0) / nums.length
    : o.pick === 'max' ? Math.max(...nums)
    : o.pick === 'min' ? Math.min(...nums)
    : o.pick === 'count' ? nums.length
    : nums.at(-1)!;
  return { ...base, value, label };
}

/** How it stands against its goal: the part done, and its colour. */
export function standing(v: GoalValue, goalIs: Opts['goalIs']): { part: number; tone: 'ok' | 'warn' | 'alert' | 'accent' } | undefined {
  if (v.value === undefined || v.goal === undefined) return undefined;
  const part = v.value / v.goal;
  if (goalIs === 'limit') return { part, tone: part > 1 ? 'alert' : part >= 0.9 ? 'warn' : 'ok' };
  return { part, tone: part >= 1 ? 'ok' : 'accent' };
}

function drawGoal(g: Graphics, ctx: Ctx, v: GoalValue, o: Opts, box: Box): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  const st = standing(v, o.goalIs);
  const fmt = (n: number) => withUnit(formatNumber(n, ctx.locale, o.decimals), o.prefix, o.suffix);
  const headH = Math.round(Math.max(11, Math.min(32, box.h * 0.14)));
  const lineH = st ? Math.round(Math.max(14, Math.min(34, box.h * 0.13))) : 0;
  const barH = st ? Math.max(3, Math.round(box.h * 0.035)) : 0;
  const gap = Math.round(box.h * 0.03);
  // The label, and the share of the goal on the right.
  const hs = Math.round(headH * 0.78);
  const head = { size: hs, family: theme.fonts.sans, color: c.inkDim, smallCaps: true, tracking: 0.6 };
  // How wide a text paints, its ink included.
  const inkW = (text: string, f: Parameters<typeof kit.measureTracked>[2]) => {
    const o = overhang(g, kit, text, f);
    return kit.measureTracked(g, text, f) + o.left + o.right;
  };
  let pct = st ? `${formatNumber(Math.round(st.part * 100), ctx.locale, 0)}%` : '';
  const pf = { ...head, family: theme.fonts.sansBold, color: st ? c[st.tone] : c.inkDim };
  // The share a little smaller if it must; one that still doesn't fit (a value thousands of times
  // its goal) is left out: the line and the bar under the number say it.
  const pctRoom = v.label ? box.w * 0.6 : box.w;
  while (pct && pf.size > Math.max(9, Math.round(hs * 0.7)) && inkW(pct, pf) > pctRoom) pf.size--;
  if (pct && inkW(pct, pf) > pctRoom) pct = '';
  const pw = pct ? inkW(pct, pf) : 0;
  if (v.label) drawFitted(g, kit, v.label, box.x, box.y + hs, box.w - (pw ? pw + hs : 0), head);
  if (pct) drawFitted(g, kit, pct, box.x + box.w, box.y + hs, pw, { ...pf, align: 'right' });
  // The number, as big as the room left allows.
  const top = box.y + headH + gap;
  const room = box.h - headH - gap - (lineH ? lineH + gap : 0) - (barH ? barH + gap : 0);
  if (v.value === undefined) {
    const msg = v.missing?.outside ? fill(ctx.t(W.outside), { where: v.missing.where, last: LAST_CELL }) : fill(ctx.t(W.noNumber), { where: v.missing?.where ?? '—' });
    const f = { size: Math.max(10, Math.min(28, Math.round(room * 0.3))), family: theme.fonts.sans, color: c.inkDim };
    drawFitted(g, kit, msg, box.x, top + room / 2 + f.size * 0.36, box.w, f);
    return;
  }
  const text = fmt(v.value);
  const big = { size: Math.round(room * 0.9), family: theme.fonts.sansBold, color: st?.tone === 'alert' ? c.alert : c.ink };
  big.size = Math.max(10, Math.min(big.size, kit.fitSize(g, text, box.w, big, 10)));
  while (big.size > 10 && inkW(text, big) > box.w) big.size--;
  // Centred by its ink, not its advance.
  const ob = overhang(g, kit, text, big);
  kit.drawTracked(g, text, box.x + (box.w - inkW(text, big)) / 2 + ob.left, top + room / 2 + big.size * 0.36, big);
  if (!st || v.goal === undefined) return;
  // "of 5,000 €" and what is left to it (or over it).
  const ls = Math.round(lineH * 0.72);
  const ly = box.y + box.h - barH - gap - (lineH - ls) / 2 - ls * 0.15;
  const lf = { size: ls, family: theme.fonts.sans, color: c.inkDim };
  const rest = v.goal - v.value;
  const right =
    o.goalIs === 'limit' ? (rest >= 0 ? fill(ctx.t(W.left), { n: fmt(rest) }) : fill(ctx.t(W.over), { n: fmt(-rest) }))
    : rest > 0 ? fill(ctx.t(W.toGo), { n: fmt(rest) })
    : ctx.t(W.reached);
  const rf = { ...lf, family: theme.fonts.sansBold, color: st.tone === 'accent' ? c.ink : c[st.tone] };
  const rw = Math.min(box.w * 0.6, kit.measureTracked(g, right, rf));
  const left = fill(ctx.t(o.goalIs === 'limit' ? W.limit : W.ofGoal), { goal: fmt(v.goal) });
  drawFitted(g, kit, left, box.x, ly, box.w - rw - ls, lf);
  drawFitted(g, kit, right, box.x + box.w, ly, rw + 1, { ...rf, align: 'right' });
  // The bar.
  const by = box.y + box.h - barH;
  g.save();
  g.fillStyle = c.surface;
  g.fillRect(box.x, by, box.w, barH);
  g.fillStyle = c[st.tone];
  g.fillRect(box.x, by, Math.round(box.w * Math.max(0, Math.min(1, st.part))), barH);
  g.restore();
}

export const goal = defineWidget({
  id: 'goal',
  name: L('Number with a goal', 'Cifra con objetivo', 'Zahl mit Ziel', '数字与目标', '數字與目標'),
  description: L(
    'One number of a sheet, big: a cell (a total) or the last, the sum, the average… of a column. With a goal, how far it is: the share, what is left and a bar, green when it is reached, or red past a limit (a budget).',
    'Una cifra de una hoja, en grande: una celda (un total) o el último, la suma, la media… de una columna. Con un objetivo, cuánto falta: el porcentaje, lo que queda y una barra, verde al cumplirlo, o roja al pasar un límite (un presupuesto).',
    'Eine Zahl einer Tabelle, groß: eine Zelle (eine Summe) oder der letzte Wert, die Summe, der Durchschnitt … einer Spalte. Mit Ziel, wie weit es noch ist: Anteil, Rest und ein Balken, grün beim Erreichen, rot über einer Grenze (Budget).',
    '表格中的一个数字，大字显示：某个单元格（合计），或某列的最后一个、总和、平均值……设了目标时显示进度：百分比、剩余和进度条，达成后变绿，超过上限（预算）变红。',
    '試算表中的一個數字，大字顯示：某個儲存格（合計），或某欄的最後一個、總和、平均值……設了目標時顯示進度：百分比、剩餘和進度條，達成後變綠，超過上限（預算）變紅。',
  ),
  icon: 'target',
  category: 'productivity',
  tags: ['sheet', 'spreadsheet', 'google sheets', 'excel', 'csv', 'kpi', 'goal', 'budget'],
  size: { min: { w: 160, h: 90 }, preferred: { w: 360, h: 200 } },
  options,
  sources: [TABLE],
  redraw: 'never',
  empty: ({ sources }) => !sheetOf(sources),
  render(g, ctx) {
    const s = sheetOf(ctx.sources);
    if (!s) return;
    drawGoal(g, ctx, goalValue(s, ctx.options), ctx.options, ctx.box);
  },
  demo: ({ now, locale }) => ({ options: { column: demoColumn('raised', locale), pick: 'sum' as const, goal: 10_000, suffix: ' €' }, sources: { [TABLE]: demoTable(now, locale) } }),
});
