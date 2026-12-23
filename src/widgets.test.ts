import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as kit from '@loksly/lcd-canvas-kit';
import { createBaseContext, themeById, type Theme } from '@kiosko/sdk';
import { renderWidget } from '@kiosko/sdk/testing';
import { createCanvas } from '@napi-rs/canvas';
import plugin from './index.ts';
import { goal, goalValue, standing } from './goal.ts';
import { sortedRows, shownColumns, table } from './grid.ts';
import { ranked, ranking } from './ranking.ts';
import { cellText, formatNumber, isYearColumn } from './draw.ts';
import { demoTable } from './demo.ts';
import { TABLE, type SheetData } from './source.ts';
import { parseCsv, toTable } from './table.ts';
import { readXlsx } from './xlsx.ts';
import { PANEL_FONTS, panelTheme } from './test-helpers.ts';

const now = Date.UTC(2026, 11, 9, 10, 47);
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const sheet = (csv: string, decimal: '.' | ',' = '.'): SheetData => ({ ...toTable(parseCsv(csv)), from: 'test.csv', decimal });
const owid = sheet(fixture('owid-renewables.csv'));
const demo = demoTable(now, 'en');
type GoalOpts = Parameters<typeof goalValue>[1];
const goalOpts = (o: Record<string, unknown>) => ({ ...(goal.options!.default as GoalOpts), ...o }) as GoalOpts;

test('the number: a cell, or the last, first, sum, average, largest, smallest or count of a column', () => {
  const s = sheet('Month;Sales;Target\nJan;1.200,50;5000\nFeb;800;\nMar;n/a;\nTotal;2.000,50;5000\n', ',');
  const v = (o: Record<string, unknown>) => goalValue(s, goalOpts(o)).value;
  assert.equal(v({ column: 'Sales' }), 2000.5);
  assert.equal(v({ column: 'B', pick: 'first' }), 1200.5);
  assert.equal(v({ column: 'sales', pick: 'max' }), 2000.5);
  assert.equal(v({ column: 'Sales', pick: 'min' }), 800);
  assert.equal(v({ column: 'Sales', pick: 'count' }), 3);
  assert.equal(v({ column: 'Sales', pick: 'sum' }), 4001);
  assert.equal(v({ column: 'Sales', pick: 'average' }), 4001 / 3);
  // A cell, as the sheet numbers it (row 1 is the column names).
  assert.equal(v({ cell: 'B5' }), 2000.5);
  // No column given: the first with numbers.
  assert.equal(goalValue(s, goalOpts({})).label, 'Sales');
  // The goal from a cell.
  const g = goalValue(s, goalOpts({ cell: 'b5', goalCell: 'C5', label: 'Q1' }));
  assert.deepEqual(g, { goal: 5000, value: 2000.5, label: 'Q1' });
  // Nothing there: says where.
  assert.deepEqual(goalValue(s, goalOpts({ cell: 'A1' })).missing, { where: 'A1' });
  assert.deepEqual(goalValue(s, goalOpts({ column: 'Nope' })).missing, { where: 'Nope' });
});

test('against the goal: a target turns green when reached; a limit warns near it and turns red past it', () => {
  assert.deepEqual(standing({ value: 50, goal: 100, label: '' }, 'target'), { part: 0.5, tone: 'accent' });
  assert.deepEqual(standing({ value: 120, goal: 100, label: '' }, 'target'), { part: 1.2, tone: 'ok' });
  assert.equal(standing({ value: 80, goal: 100, label: '' }, 'limit')!.tone, 'ok');
  assert.equal(standing({ value: 95, goal: 100, label: '' }, 'limit')!.tone, 'warn');
  assert.equal(standing({ value: 101, goal: 100, label: '' }, 'limit')!.tone, 'alert');
  assert.equal(standing({ value: 5, label: '' }, 'target'), undefined);
});

test('the goal widget says what is left, or how much over, in the screen’s language', () => {
  const r = renderWidget(goal, { now, locale: 'es', sources: { [TABLE]: demoTable(now, 'es') }, options: { column: 'Km', pick: 'sum', goal: 2500, goalIs: 'limit', suffix: ' km', label: 'Km' } });
  assert.equal(r.outside, 0);
  assert.ok(r.texts.includes('2521 km'), r.texts.join(' | '));
  assert.ok(r.texts.includes('límite 2500 km'));
  assert.ok(r.texts.includes('21 km de más'));
  const en = renderWidget(goal, { now, locale: 'en' });
  assert.ok(en.texts.includes('7,080 €'), en.texts.join(' | '));
  assert.ok(en.texts.includes('2,920 € to go'));
  assert.ok(en.texts.includes('71%'));
  const none = renderWidget(goal, { now, sources: { [TABLE]: demo }, options: { cell: 'Z9' } });
  assert.ok(none.texts.includes('No number in Z9'));
});

test('the table: sorted by a column (numbers as numbers, empty cells last), the columns asked for', () => {
  const s = sheet('Name,Score,Team\nAnn,5,b\nBob,,a\nCid,12,c\nDee,7,\n');
  const by = (col: string, order: 'asc' | 'desc') => sortedRows(s, col, order, 'en').map((r) => r[0]);
  assert.deepEqual(by('Score', 'desc'), ['Cid', 'Dee', 'Ann', 'Bob']);
  assert.deepEqual(by('Score', 'asc'), ['Ann', 'Dee', 'Cid', 'Bob']);
  assert.deepEqual(by('Team', 'asc'), ['Bob', 'Ann', 'Cid', 'Dee']);
  assert.deepEqual(by('', 'asc'), ['Ann', 'Bob', 'Cid', 'Dee']);
  assert.deepEqual(shownColumns(s, ['Team', 'name', 'Nope', 'A']), [2, 0]);
  assert.deepEqual(shownColumns(s, []), [0, 1, 2]);
});

test('cells as shown: numbers in the screen’s language, years without marks, long decimals rounded', () => {
  assert.equal(cellText(1234.5, 'de', '.', 2), '1.234,5');
  assert.equal(cellText(2025, 'en', '.', 2, true), '2025');
  assert.equal(cellText(2025, 'en', '.', 2), '2,025');
  assert.equal(cellText('87.28814', 'es', '.', 2), '87,29');
  assert.equal(cellText('1.240,00 €', 'en', ',', 2), '1.240,00 €');
  assert.equal(cellText('2015', 'en', '.', 2), '2015');
  assert.equal(cellText(null, 'en', '.'), '');
  assert.equal(cellText(true, 'en', '.'), '✓');
  assert.ok(isYearColumn('Year') && isYearColumn(' año ') && isYearColumn('年份') && !isYearColumn('Years active'));
  assert.equal(formatNumber(1234.567, 'zh-CN', 1), '1,234.6');
});

test('the ranking: largest first, same names added up, rows without a number left out', () => {
  const s = sheet('Who,Steps\nAnn,4000\nBob,9000\nAnn,6000\nCid,—\n');
  assert.deepEqual(ranked(s, { labelColumn: '', valueColumn: '', order: 'desc' }), [{ name: 'Ann', value: 10000 }, { name: 'Bob', value: 9000 }]);
  assert.deepEqual(ranked(s, { labelColumn: 'Who', valueColumn: 'Steps', order: 'asc' }).map((r) => r.name), ['Bob', 'Ann']);
  // Real data (Our World in Data, recorded): the countries with most renewable electricity in 2025.
  const y2025: SheetData = { ...owid, rows: owid.rows.filter((r) => r[2] === '2025') };
  const top = ranked(y2025, { labelColumn: 'entity', valueColumn: 'D', order: 'desc' });
  assert.equal(top.length, y2025.rows.length);
  assert.ok(top[0]!.value >= top[1]!.value && top[1]!.value >= top.at(-1)!.value);
  assert.ok(top[0]!.value <= 100);
  const r = renderWidget(ranking, { now, size: { w: 360, h: 260 }, sources: { [TABLE]: y2025 }, options: { labelColumn: 'entity', valueColumn: 'D', decimals: 1, suffix: '%' } });
  assert.equal(r.outside, 0);
  assert.equal(r.texts[0], '1');
  assert.ok(r.texts.some((t) => /^\+\d+/.test(t)), 'says how many more');
});

test('a real table: the OWID CSV, years as written and long decimals rounded', () => {
  const r = renderWidget(table, { now, size: { w: 480, h: 280 }, locale: 'de', sources: { [TABLE]: owid }, options: { columns: ['entity', 'year', 'D'], sortBy: 'D' } });
  assert.equal(r.outside, 0);
  assert.ok(r.texts.includes('2025') || r.texts.includes('2015'));
  assert.ok(r.texts.includes('100'), r.texts.join(' | '));
  assert.ok(!r.texts.some((t) => /\d[.,]\d{3,}/.test(t) && !/^\d{1,3}(\.\d{3})+$/.test(t)), 'no long decimals');
});

test('on a wide bar the rows go in blocks side by side, each with its column names, the text bigger', async () => {
  const eu: SheetData = { ...toTable(await readXlsx(new Uint8Array(readFileSync(new URL('./fixtures/owid-europe.xlsx', import.meta.url)))), 1), from: 'x.xlsx', decimal: '.' };
  const options = { columns: ['Country', 'Year', 'Renewables %'], sortBy: 'Renewables %' };
  const bar = renderWidget(table, { now, size: { w: 1904, h: 446 }, locale: 'de', sources: { [TABLE]: eu }, options });
  assert.equal(bar.outside, 0);
  const heads = bar.texts.filter((t) => t === 'Country').length;
  assert.ok(heads >= 2, `blocks: ${heads}`);
  assert.equal(bar.texts.filter((t) => /^\d+,\d+$|^\d+$/.test(t) && t !== '2015' && t !== '2025').length, 20, 'all 20 rows shown');
  assert.ok(!bar.texts.some((t) => /weitere/.test(t)));
  // Nine rows asked for: nine shown, in blocks, and the rest counted.
  const nine = renderWidget(table, { now, size: { w: 960, h: 300 }, locale: 'en', sources: { [TABLE]: eu }, options: { ...options, rows: 9 } });
  assert.ok(nine.texts.includes('+11 more'), nine.texts.join(' | '));
  // A narrow card: one block.
  const card = renderWidget(table, { now, size: { w: 320, h: 240 }, locale: 'en', sources: { [TABLE]: eu }, options });
  assert.equal(card.texts.filter((t) => t === 'Country').length, 1);
});

test('the columns span the tile: the first at its left edge, the last at its right one', () => {
  for (const [w, h] of [[460, 230], [760, 410], [1880, 1010], [440, 410]] as const) {
    const canvas = createCanvas(w, h);
    const theme = themeById('midnight');
    const g = canvas.getContext('2d');
    const ctx = { ...createBaseContext({ now, locale: 'en' }), kit, theme, fonts: theme.fonts, box: { x: 0, y: 0, w, h }, options: { ...table.options!.default, columns: ['Team', 'Raised'] }, sources: { [TABLE]: demo } };
    const at: { text: string; x: number }[] = [];
    table.render(g as never, { ...ctx, kit: { ...kit, drawTracked: (...a: Parameters<typeof kit.drawTracked>) => (at.push({ text: a[1], x: a[2] }), kit.drawTracked(...a)) } } as never);
    const [first, last] = [at.find((t) => t.text === 'Team'), at.filter((t) => t.text === 'Raised').at(-1)];
    assert.ok(first && last && first.x <= 3 && last.x >= w - 4, `${w}x${h}: ${first?.x}..${last?.x}`);
  }
});

test('nothing to show: an empty tile (no sheet yet), or “no rows”', () => {
  for (const w of plugin.widgets ?? []) assert.equal(w.empty?.({ sources: {}, options: w.options!.default, now } as never), true, w.id);
  const blank: SheetData = { columns: ['A'], rows: [], cut: 0, cells: [], from: 'x', decimal: '.' };
  assert.equal(table.empty?.({ sources: { [TABLE]: blank }, options: table.options!.default, now } as never), true);
  const r = renderWidget(ranking, { now, sources: { [TABLE]: blank }, demo: false });
  assert.equal(r.error, undefined);
});

// Small and odd sizes in every language; the big ones (slow to check) in two.
const LOCALES = ['en', 'es', 'de', 'zh-CN', 'zh-TW'];
const SIZES = [{ w: 160, h: 90 }, { w: 200, h: 120 }, { w: 320, h: 240 }, { w: 160, h: 400 }];
const BIG = [{ w: 1920, h: 462 }, { w: 600, h: 800 }];

/** Where the widgets paint outside their box, with the system's fonts or with the given theme's. */
function spills(theme: (id: string) => string | Theme = (id) => id): string[] {
  const problems: string[] = [];
  const long: SheetData = { ...demo, rows: demo.rows.map((r, i) => [`${r[0]} ${'Fernández-Villaverde'.repeat(i % 2)}`, 123456789.123 * (i + 1), r[2] ?? null, r[3] ?? null]) };
  for (const w of plugin.widgets ?? []) {
    const cases = [
      ...SIZES.flatMap((size) => LOCALES.map((locale) => ({ size, locale }))),
      ...BIG.flatMap((size) => ['de', 'zh-TW'].map((locale) => ({ size, locale }))),
      ...LOCALES.map((locale) => ({ size: w.size!.preferred!, locale })),
    ];
    for (const { size, locale } of cases) {
      const runs: [string, Record<string, unknown>, Record<string, unknown> | undefined][] = [
        ['demo', { [TABLE]: demoTable(now, locale) }, undefined],
        ['owid', { [TABLE]: owid }, {}],
        ['long', { [TABLE]: long }, { suffix: ' km/h', prefix: 'US$', goal: 99, label: 'A very long label for a number with a goal' }],
      ];
      for (const [label, sources, options] of runs) {
        const r = renderWidget(w, { now, size, locale, sources, ...(options ? { options } : {}), theme: theme(size.w === 600 ? 'ink' : 'midnight') });
        const where = `${w.id} ${size.w}×${size.h} ${locale} ${label}`;
        if (r.error) problems.push(`${where}: ${r.error}`);
        else if (r.outside > 0) problems.push(`${where}: ${r.outside} px outside`);
      }
    }
  }
  return problems;
}

test('every widget, at every size and language, with the demo and with real data, paints inside its box', () => {
  assert.deepEqual(spills(), []);
});

// Text is kept in by its ink, not its advance (a "T" or an "A" paints before its start in some
// fonts), and a share of the goal that can't fit is left out rather than painted past the tile.
test('and with the panel’s own fonts, the same on every system', { skip: PANEL_FONTS ? false : 'DejaVu not found' }, () => {
  assert.deepEqual(spills(panelTheme), []);
});

test('a cell past the part kept says so, instead of "no number"; a label column with numbers in it is not the value', () => {
  const s = sheet('Room,Booked\nAula 3,12\nAula 7,30\n');
  assert.deepEqual(goalValue(s, goalOpts({ cell: 'B2000' })), { label: 'B2000', missing: { where: 'B2000', outside: true } });
  assert.deepEqual(goalValue(s, goalOpts({ column: 'Booked', goalCell: 'BZ1' })).missing, { where: 'BZ1', outside: true });
  const r = renderWidget(goal, { now, locale: 'es', size: { w: 1200, h: 300 }, sources: { [TABLE]: s }, options: { cell: 'B2000' } });
  assert.ok(r.texts.includes('B2000: solo se leen las celdas de A1 a BH1000'), r.texts.join(' | '));
  // "Aula 3" is a name: the value is the bookings, ranked by room.
  assert.equal(goalValue(s, goalOpts({})).value, 30);
  assert.deepEqual(ranked(s, { labelColumn: '', valueColumn: '', order: 'desc' }), [{ name: 'Aula 7', value: 30 }, { name: 'Aula 3', value: 12 }]);
  // Worked out once for the same sheet and options.
  assert.equal(ranked(s, { labelColumn: '', valueColumn: '', order: 'desc' }), ranked(s, { labelColumn: '', valueColumn: '', order: 'desc' }));
});
