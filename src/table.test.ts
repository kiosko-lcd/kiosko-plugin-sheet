import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cellAt, cellKept, cellRef, columnIndex, delimiterOf, findColumn, firstNumberColumn, firstTextColumn, LAST_CELL, letters, parseCsv, toNumber, toTable, MAX_ROWS } from './table.ts';
import { readXlsx, isXlsx } from './xlsx.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

test('CSV: quotes, doubled quotes, line breaks inside quotes, CRLF and a BOM', () => {
  const rows = parseCsv('﻿name,note\r\n"Smith, Ann","said ""hi""\r\nand left"\r\nBob,\r\n');
  assert.deepEqual(rows, [
    ['name', 'note'],
    ['Smith, Ann', 'said "hi"\r\nand left'],
    ['Bob', ''],
  ]);
  // No newline at the end: the last row is kept.
  assert.deepEqual(parseCsv('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('CSV: the separator is told from the first line (comma, semicolon, tab), not from inside quotes', () => {
  assert.equal(delimiterOf('a,b,c\n1;2'), ',');
  assert.equal(delimiterOf('Equipo;Km;Recaudado\nAlfa;412,5;1.240'), ';');
  assert.equal(delimiterOf('a\tb\n'), '\t');
  assert.equal(delimiterOf('"x;y;z",b\n'), ',');
  assert.equal(delimiterOf('only'), ',');
  assert.deepEqual(parseCsv('Equipo;Km\nAlfa;412,5'), [['Equipo', 'Km'], ['Alfa', '412,5']]);
});

test('numbers as people write them', () => {
  const cases: [string | number, '.' | ',', number | undefined][] = [
    [42, '.', 42],
    ['1234.5', '.', 1234.5],
    ['1,234.5', '.', 1234.5],
    ['1.234,5', ',', 1234.5],
    ['1 234,5', ',', 1234.5],
    ['1 234,5', ',', 1234.5],
    ["1'234.5", '.', 1234.5],
    ['12%', '.', 12],
    ['-3', '.', -3],
    ['−3', '.', -3],
    ['(3)', '.', -3],
    ['€ 7,50', ',', 7.5],
    ['7.50 €', '.', 7.5],
    ['$3,400', '.', 3400],
    ['1,234,567', '.', 1234567],
    ['1.234.567', ',', 1234567],
    // Ambiguous: a thousand in English, one point two in Spanish.
    ['1,234', '.', 1234],
    ['1,234', ',', 1.234],
    ['1.234', ',', 1234],
    ['1.234', '.', 1.234],
    ['+5', '.', 5],
    ['0.5', ',', 0.5],
  ];
  for (const [v, d, want] of cases) assert.equal(toNumber(v, d), want, `${v} (${d})`);
  for (const v of ['4. Senior', 'CA', '', '  ', '1,23,4', '12 apples', '2024-05-01', 'v1.2.3', '.', null, true]) assert.equal(toNumber(v as never), undefined, String(v));
});

test('only currencies, % and units go around a number: labels with a number in them stay texts', () => {
  const cases: [string, '.' | ',', number | undefined][] = [
    ['Aula 3', '.', undefined],
    ['Jan 2025', '.', undefined],
    ['ID-123', '.', undefined],
    ['Q1 2026', '.', undefined],
    ['Room 12b', '.', undefined],
    ['Team 7', ',', undefined],
    ['3 Aulas', '.', undefined],
    ['3M', '.', undefined],
    ['US$ 3,400', '.', 3400],
    ['R$ 12,50', ',', 12.5],
    ['EUR 12', '.', 12],
    ['12 eur', '.', 12],
    ['-12 €', ',', -12],
    ['£7.5', '.', 7.5],
    ['¥1,200', '.', 1200],
    ['12 kg', ',', 12],
    ['3,5 h', ',', 3.5],
    ['21,5 ºC', ',', 21.5],
    ['8 kWh', '.', 8],
    ['40 uds.', ',', 40],
    ['2‰', '.', 2],
  ];
  for (const [v, d, want] of cases) assert.equal(toNumber(v, d), want, `${v} (${d})`);
  // A column of such labels is not taken for the numbers, and a ranking names its rows by it.
  const t = toTable(parseCsv('Room,Booked\nAula 3,12\nAula 7,30\nJan 2025,4\n'));
  assert.equal(firstNumberColumn(t, '.'), 1);
  assert.equal(firstTextColumn(t, '.'), 0);
});

test('cells A1 to BH1000 are kept, past Z and past row 100', () => {
  const raw = Array.from({ length: 1_200 }, (_, r) => Array.from({ length: 70 }, (_, c) => `${letters(c)}${r + 1}`));
  const t = toTable(raw);
  assert.equal(LAST_CELL, 'BH1000');
  assert.equal(cellAt(t, 'AA5'), 'AA5');
  assert.equal(cellAt(t, 'B150'), 'B150');
  assert.equal(cellAt(t, 'BH1000'), 'BH1000');
  assert.equal(cellAt(t, 'BI1'), undefined);
  assert.equal(cellAt(t, 'A1001'), undefined);
  assert.deepEqual(['A1', 'BH1000', 'BI1', 'A1001', 'A0', 'nope'].map(cellKept), [true, true, false, false, false, false]);
});

test('cells named like a spreadsheet does', () => {
  assert.equal(columnIndex('A'), 0);
  assert.equal(columnIndex('z'), 25);
  assert.equal(columnIndex('AB'), 27);
  assert.equal(columnIndex('A1'), -1);
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(letters), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  assert.deepEqual(cellRef('B7'), { col: 1, row: 7 });
  assert.deepEqual(cellRef(' $C$12 '), { col: 2, row: 12 });
  assert.equal(cellRef('7B'), undefined);
});

test('a Google Sheets CSV export (recorded) becomes a table', () => {
  const t = toTable(parseCsv(fixture('google-class-data.csv').toString('utf8')));
  assert.deepEqual(t.columns, ['Student Name', 'Gender', 'Class Level', 'Home State', 'Major', 'Extracurricular Activity']);
  assert.equal(t.rows.length, 30);
  assert.deepEqual(t.rows[0], ['Alexandra', 'Female', '4. Senior', 'CA', 'English', 'Drama Club']);
  assert.equal(t.cut, 0);
  // All text: no column of numbers ("4. Senior" is not one).
  assert.equal(firstNumberColumn(t, '.'), -1);
  assert.equal(firstTextColumn(t, '.'), 0);
  assert.equal(findColumn(t, 'home state'), 3);
  assert.equal(findColumn(t, 'E'), 4);
  assert.equal(findColumn(t, 'Z'), -1);
});

test('the same sheet as .xlsx (recorded from Google) gives the same table', async () => {
  const bytes = new Uint8Array(fixture('google-class-data.xlsx'));
  assert.ok(isXlsx(bytes));
  const csv = toTable(parseCsv(fixture('google-class-data.csv').toString('utf8')));
  const xlsx = toTable(await readXlsx(bytes));
  assert.deepEqual(xlsx.columns, csv.columns);
  assert.equal(xlsx.rows.length, csv.rows.length);
  assert.deepEqual(xlsx.rows.at(-1), csv.rows.at(-1));
});

test('a CSV of numbers (Our World in Data, recorded): numbers found, empty cells kept as such', () => {
  const t = toTable(parseCsv(fixture('owid-renewables.csv').toString('utf8')));
  assert.equal(t.columns.length, 5);
  assert.equal(t.rows.length, 384);
  assert.equal(firstNumberColumn(t, '.'), 2, 'the year is the first column of numbers');
  assert.equal(firstTextColumn(t, '.'), 0);
  const spain = t.rows.filter((r) => r[0] === 'Spain');
  assert.equal(spain.length, 2);
  assert.equal(toNumber(spain[1]![3]!, '.'), 55.858135);
  assert.equal(spain[0]![4], null);
});

test('an .xlsx with a title row, dates and a second tab: skipRows, ISO dates, cells by name', async () => {
  const bytes = new Uint8Array(fixture('owid-europe.xlsx'));
  const t = toTable(await readXlsx(bytes), 1);
  assert.deepEqual(t.columns, ['Country', 'Code', 'Year', 'Renewables %', 'As of']);
  assert.equal(t.rows.length, 20);
  assert.equal(typeof t.rows[0]![2], 'number');
  assert.match(String(t.rows[0]![4]), /^\d{4}-\d{2}-\d{2}$/);
  // The cells as the sheet has them, title included.
  assert.match(String(cellAt(t, 'A1')), /^Share of electricity/);
  assert.equal(cellAt(t, 'A2'), 'Country');
  const summary = toTable(await readXlsx(bytes, 'Summary'));
  assert.equal(cellAt(summary, 'B1'), 10);
  assert.equal(cellAt(summary, 'B2'), 98.99882);
  assert.equal(cellAt(summary, 'Z99'), undefined);
});

test('blank rows go, trailing empty columns go, and nameless columns take their letter', () => {
  const t = toTable([[null, null], ['Name', '', 'Score', null, null], ['Ann', 'x', 5, null], [null, null, null], ['Bob', '', 7, '']]);
  assert.deepEqual(t.columns, ['Name', 'B', 'Score']);
  assert.deepEqual(t.rows, [['Ann', 'x', 5], ['Bob', null, 7]]);
});

test('a huge sheet is cut, and says how much', () => {
  const raw = [['n'], ...Array.from({ length: MAX_ROWS + 30 }, (_, i) => [i])];
  const t = toTable(raw);
  assert.equal(t.rows.length, MAX_ROWS);
  assert.equal(t.cut, 30);
  // The CSV parser keeps a few more than that, and only counts the rest.
  const csv = parseCsv(`n\n${Array.from({ length: MAX_ROWS + 500 }, (_, i) => i).join('\n')}\n\n`);
  assert.equal(csv.length, MAX_ROWS + 50);
  assert.equal(csv.more, 451);
  assert.equal(toTable(csv).cut, 500);
});
