import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataUrl, looksXlsx, shownLink } from './links.ts';

const ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

test('a Google Sheet shared by link: its CSV export, of the tab in the address', () => {
  assert.equal(dataUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`), `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv`);
  assert.equal(dataUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=1234567`), `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=1234567`);
  assert.equal(dataUrl(` https://docs.google.com/spreadsheets/d/${ID}/edit?gid=42#gid=42 `), `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=42`);
  assert.equal(dataUrl(`https://docs.google.com/spreadsheets/d/${ID}`), `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv`);
});

test('a Google Sheet published to the web: its published CSV', () => {
  const e = '2PACX-1vSexample_published-id';
  assert.equal(dataUrl(`https://docs.google.com/spreadsheets/d/e/${e}/pubhtml`), `https://docs.google.com/spreadsheets/d/e/${e}/pub?output=csv`);
  assert.equal(dataUrl(`https://docs.google.com/spreadsheets/d/e/${e}/pubhtml?gid=7&single=true`), `https://docs.google.com/spreadsheets/d/e/${e}/pub?output=csv&gid=7&single=true`);
  // Already a CSV or .xlsx link: as it is.
  const csv = `https://docs.google.com/spreadsheets/d/e/${e}/pub?gid=0&single=true&output=csv`;
  assert.equal(dataUrl(csv), csv);
  const xlsx = `https://docs.google.com/spreadsheets/d/e/${e}/pub?output=xlsx`;
  assert.equal(dataUrl(xlsx), xlsx);
  assert.ok(looksXlsx(xlsx));
});

test('other links are asked as they are; .xlsx told by its address', () => {
  const export_ = `https://docs.google.com/spreadsheets/d/${ID}/export?format=xlsx`;
  assert.equal(dataUrl(export_), export_);
  assert.ok(looksXlsx(export_));
  const owid = 'https://ourworldindata.org/grapher/share-electricity-renewables.csv?v=1';
  assert.equal(dataUrl(owid), owid);
  assert.ok(!looksXlsx(owid));
  assert.ok(looksXlsx('https://example.com/files/sales.XLSX'));
  assert.ok(looksXlsx('https://example.com/sales.xlsx?dl=1'));
  assert.equal(dataUrl('not a link'), 'not a link');
});

test('messages name only the host: a sheet’s address is as good as a password', () => {
  assert.equal(shownLink(`https://docs.google.com/spreadsheets/d/${ID}/export?format=csv`), 'docs.google.com');
  assert.equal(shownLink('nonsense'), '?');
});
