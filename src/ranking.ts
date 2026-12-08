/**
 * `sheet/ranking`: the rows of a sheet ranked by a number, each with a bar
 * as long as its share of the first: sales by person, points by team, steps
 * by family member.
 */
import { defineWidget, drawEmpty, drawMore, listLayout, listOptions, t, type Box, type Graphics } from '@kiosko/sdk';
import { drawFitted, formatNumber, withUnit, type Ctx } from './draw.ts';
import { columnChoice, unitOptions } from './goal.ts';
import { orderOption } from './grid.ts';
import { L } from './i18n.ts';
import { demoColumn, demoTable } from './demo.ts';
import { sheetOf, TABLE, type SheetData } from './source.ts';
import { findColumn, firstNumberColumn, firstTextColumn, textOf, toNumber } from './table.ts';
import { W } from './words.ts';

const options = t.object({
  labelColumn: columnChoice(L('Names from', 'Nombres de', 'Namen aus', '名称列', '名稱欄'), L('A column. Empty: the first with text.', 'Una columna. Vacío: la primera con texto.', 'Eine Spalte. Leer: die erste mit Text.', '某一列。留空：第一个文字列。', '某一欄。留空：第一個文字欄。')),
  valueColumn: columnChoice(L('Ranked by', 'Clasificado por', 'Rangfolge nach', '排名依据', '排名依據'), L('A column of numbers. Empty: the first.', 'Una columna de números. Vacío: la primera.', 'Eine Zahlenspalte. Leer: die erste.', '数字列。留空：第一个。', '數字欄。留空：第一個。')),
  order: orderOption,
  ...listOptions(),
  ...unitOptions,
});
type Opts = typeof options.default;

export interface Ranked {
  name: string;
  value: number;
}

/** Rankings worked out, by sheet (a new read is a new object) and options: `empty` and `render` ask for the same. */
const worked = new WeakMap<SheetData, Map<string, Ranked[]>>();

/** The rows with a number, ranked. Same names (two rows of one person) add up. */
export function ranked(s: SheetData, o: Pick<Opts, 'labelColumn' | 'valueColumn' | 'order'>): Ranked[] {
  const key = JSON.stringify([o.labelColumn, o.valueColumn, o.order]);
  let byOptions = worked.get(s);
  if (!byOptions) worked.set(s, (byOptions = new Map()));
  let r = byOptions.get(key);
  if (!r) byOptions.set(key, (r = rank(s, o)));
  return r;
}

function rank(s: SheetData, o: Pick<Opts, 'labelColumn' | 'valueColumn' | 'order'>): Ranked[] {
  const vc = o.valueColumn.trim() ? findColumn(s, o.valueColumn) : firstNumberColumn(s, s.decimal);
  const lc = o.labelColumn.trim() ? findColumn(s, o.labelColumn) : firstTextColumn(s, s.decimal);
  if (vc < 0) return [];
  const sums = new Map<string, number>();
  s.rows.forEach((r, i) => {
    const v = toNumber(r[vc]!, s.decimal);
    if (v === undefined) return;
    const name = lc >= 0 ? textOf(r[lc]!).trim() || `#${i + 1}` : `#${i + 1}`;
    sums.set(name, (sums.get(name) ?? 0) + v);
  });
  const sign = o.order === 'asc' ? 1 : -1;
  return [...sums].map(([name, value]) => ({ name, value })).sort((a, b) => sign * (a.value - b.value));
}

function drawRanking(g: Graphics, ctx: Ctx, s: SheetData, o: Opts, box: Box): void {
  const { kit, theme } = ctx;
  const c = theme.colors;
  const list = ranked(s, o);
  if (!list.length) return drawEmpty(g, ctx, ctx.t(W.noRows));
  const plan = listLayout(box, list.length, o, { sizes: { 'one-line': { min: 26, max: 56 } } });
  const top = Math.max(...list.map((r) => Math.abs(r.value))) || 1;
  const values = list.slice(0, plan.shown).map((r) => withUnit(formatNumber(r.value, ctx.locale, o.decimals), o.prefix, o.suffix));
  // Text as big as the row allows, but small enough to leave the names some room in a narrow tile.
  const bold = { size: plan.textSize, family: theme.fonts.sansBold, color: c.ink };
  const widths = () => ({ vw: Math.max(...values.map((v) => kit.measureTracked(g, v, bold))), rankW: kit.measureTracked(g, String(plan.shown), bold) + bold.size * 0.6 });
  let { vw, rankW } = widths();
  while (bold.size > 9 && rankW + vw + bold.size * 0.6 > box.w * 0.6) {
    bold.size--;
    ({ vw, rankW } = widths());
  }
  const ts = bold.size;
  rankW = Math.ceil(rankW);
  plan.rows.forEach((row, i) => {
    const r = list[i]!;
    const first = i === 0;
    const textY = row.y + row.h * 0.5 + ts * 0.25;
    const barH = Math.max(2, Math.round(row.h * 0.12));
    const nameX = row.x + rankW;
    const nameW = row.w - rankW - vw - ts * 0.6;
    drawFitted(g, kit, String(i + 1), row.x, textY, rankW, { ...bold, color: first ? c.accent : c.inkDim });
    kit.drawTracked(g, kit.truncate(g, r.name, Math.max(1, nameW), { ...bold, family: theme.fonts.sans }), nameX, textY, { ...bold, family: theme.fonts.sans });
    drawFitted(g, kit, values[i]!, row.x + row.w, textY, vw + ts * 0.6, { ...bold, color: first ? c.accent : c.ink, align: 'right' });
    // The bar under the name: its share of the largest.
    g.save();
    g.fillStyle = first ? c.accent : c.inkFaint;
    g.fillRect(nameX, Math.min(row.y + row.h - barH, textY + ts * 0.3), Math.max(2, Math.floor((row.w - rankW) * (Math.abs(r.value) / top))), barH);
    g.restore();
  });
  drawMore(g, ctx, plan, { indent: rankW });
}

export const ranking = defineWidget({
  id: 'ranking',
  name: L('Ranking', 'Clasificación', 'Rangliste', '排行榜', '排行榜'),
  description: L(
    'The rows of a sheet ranked by a number, each with a bar as long as its share of the first: sales by person, points by team. Rows with the same name add up.',
    'Las filas de una hoja ordenadas por un número, cada una con una barra tan larga como su parte del primero: ventas por persona, puntos por equipo. Las filas con el mismo nombre se suman.',
    'Die Zeilen einer Tabelle nach einer Zahl geordnet, jede mit einem Balken nach ihrem Anteil am Ersten: Umsatz pro Person, Punkte pro Team. Zeilen mit gleichem Namen werden addiert.',
    '按某个数字给表格各行排名，每行有一条按其占第一名比例绘制的长条：每人的销售额、每队的积分。同名的行会相加。',
    '依某個數字為試算表各列排名，每列有一條依其占第一名比例繪製的長條：每人的銷售額、每隊的積分。同名的列會相加。',
  ),
  icon: 'trophy',
  category: 'productivity',
  tags: ['sheet', 'spreadsheet', 'google sheets', 'excel', 'csv', 'ranking', 'leaderboard'],
  size: { min: { w: 160, h: 100 }, preferred: { w: 360, h: 260 } },
  options,
  sources: [TABLE],
  redraw: 'never',
  empty: ({ sources, options }) => {
    const s = sheetOf(sources);
    return !s || !ranked(s, options).length;
  },
  render(g, ctx) {
    const s = sheetOf(ctx.sources);
    if (s) drawRanking(g, ctx, s, ctx.options, ctx.box);
  },
  demo: ({ now, locale }) => ({ options: { labelColumn: demoColumn('team', locale), valueColumn: demoColumn('raised', locale), suffix: ' €' }, sources: { [TABLE]: demoTable(now, locale) } }),
});
