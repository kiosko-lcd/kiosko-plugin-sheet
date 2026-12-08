import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HttpError } from '@kiosko/sdk';
import { decimalOf, readSheet, scrubbed, sourceOptions, tableSource, useFetch, type SourceOptions } from './source.ts';
import { cellAt } from './table.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const now = Date.UTC(2026, 11, 9, 10, 47);
const ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
const opts = (o: Partial<SourceOptions>): SourceOptions => ({ ...sourceOptions.default, ...o });

/** A fetch that answers from recorded files, and remembers what it was asked. */
function recorded(answer: (url: string) => Response) {
  const asked: { url: string; agent: string }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    asked.push({ url, agent: new Headers(init?.headers).get('user-agent') ?? '' });
    return answer(url);
  }) as typeof fetch;
  useFetch(f);
  return asked;
}

test('the decimal mark: the option, or the language’s', () => {
  assert.equal(decimalOf({ decimal: 'auto' }, 'en'), '.');
  assert.equal(decimalOf({ decimal: 'auto' }, 'es'), ',');
  assert.equal(decimalOf({ decimal: 'auto' }, 'de'), ',');
  assert.equal(decimalOf({ decimal: 'auto' }, 'zh-CN'), '.');
  assert.equal(decimalOf({ decimal: ',' }, 'en'), ',');
});

test('a Google Sheet by its address: asks the CSV export once, as Kiosko, and reads the recorded answer', async () => {
  const asked = recorded(() => new Response(fixture('google-class-data.csv'), { headers: { 'content-type': 'text/csv' } }));
  const s = await readSheet(opts({ url: `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0` }), now, 'en');
  assert.deepEqual(asked.map((a) => a.url), [`https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=0`]);
  assert.match(asked[0]!.agent, /^kiosko-plugin-sheet\/\d+\.\d+\.\d+ Kiosko \(\+https:\/\/kioskolcd\.dev\)$/);
  assert.equal(s.columns[0], 'Student Name');
  assert.equal(s.rows.length, 30);
  assert.equal(s.from, 'docs.google.com');
  assert.equal('at' in s, false, 'no time of reading: the same sheet is the same data');
  assert.equal(s.decimal, '.');
});

test('an .xlsx on the web: downloaded as bytes and read, its tab by name', async () => {
  const asked = recorded(() => new Response(fixture('owid-europe.xlsx')));
  const s = await readSheet(opts({ url: 'https://files.example.org/owid-europe.xlsx', skipRows: 1 }), now, 'es');
  assert.equal(asked.length, 1);
  assert.match(asked[0]!.agent, /Kiosko/);
  assert.deepEqual(s.columns.slice(0, 3), ['Country', 'Code', 'Year']);
  assert.equal(s.rows.length, 20);
  assert.equal(s.decimal, ',');
  const summary = await readSheet(opts({ url: 'https://files.example.org/owid-europe.xlsx', sheet: 'Summary' }), now, 'en');
  assert.equal(cellAt(summary, 'B2'), 98.99882);
});

test('a sheet that is not shared answers a sign-in page: said plainly, without the link', async () => {
  recorded(() => new Response('<!DOCTYPE html><html><head><title>Google Sheets: Sign-in</title></head></html>', { headers: { 'content-type': 'text/html' } }));
  await assert.rejects(readSheet(opts({ url: `https://docs.google.com/spreadsheets/d/${ID}x/edit` }), now, 'en'), (err: Error) => {
    assert.match(err.message, /docs\.google\.com answered a web page/);
    assert.ok(!err.message.includes(ID), 'no sheet id in the message');
    return true;
  });
});

test('an .xlsx link that sends a web page (Dropbox ?dl=0, OneDrive, a sheet not shared): the same plain words, not a table of HTML', async () => {
  const page = '<!DOCTYPE html>\n<html lang="en"><head><title>book.xlsx | Dropbox</title></head><body><table><tr><td>Sign in</td></tr></table></body></html>';
  recorded(() => new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  await assert.rejects(readSheet(opts({ url: 'https://www.dropbox.com/scl/fi/secret-777/book.xlsx?dl=0' }), now, 'en'), (err: Error) => {
    assert.match(err.message, /^www\.dropbox\.com answered a web page, not the sheet/);
    assert.ok(!err.message.includes('secret-777'));
    return true;
  });
  // A file on disk that is a saved page.
  const dir = mkdtempSync(join(tmpdir(), 'kiosko-sheet-'));
  try {
    writeFileSync(join(dir, 'saved.csv'), '<html><body>…</body></html>');
    await assert.rejects(readSheet(opts({ from: 'file', path: join(dir, 'saved.csv') }), now, 'en'), /saved\.csv is a web page, not a sheet/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an .xlsx link: asked again with its ETag and Last-Modified, a 304 reads nothing, the same sheet is the same data', async () => {
  const seen: Record<string, string>[] = [];
  let changed = false;
  useFetch((async (_input: string, init?: RequestInit) => {
    const h = Object.fromEntries(new Headers(init?.headers).entries());
    seen.push(h);
    if (!changed && h['if-none-match'] === '"v1"') return new Response(null, { status: 304 });
    return new Response(fixture('owid-europe.xlsx'), { headers: { etag: changed ? '"v2"' : '"v1"', 'last-modified': 'Mon, 07 Dec 2026 10:00:00 GMT' } });
  }) as unknown as typeof fetch);
  const url = 'https://files.example.org/conditional/book.xlsx';
  const a = await readSheet(opts({ url, skipRows: 1 }), now, 'en');
  const b = await readSheet(opts({ url, skipRows: 1 }), now + 300_000, 'en');
  assert.equal(seen[0]!['if-none-match'], undefined);
  assert.equal(seen[1]!['if-none-match'], '"v1"');
  assert.equal(seen[1]!['if-modified-since'], 'Mon, 07 Dec 2026 10:00:00 GMT');
  assert.equal(b.rows, a.rows, 'not read again');
  assert.equal(JSON.stringify(b), JSON.stringify(a));
  // Another tab of the same link is its own.
  await readSheet(opts({ url, sheet: 'Summary' }), now, 'en');
  assert.equal(seen[2]!['if-none-match'], undefined);
  changed = true;
  const c = await readSheet(opts({ url, skipRows: 1 }), now + 600_000, 'en');
  assert.notEqual(c.rows, a.rows);
});

test('an .xlsx link bigger than 8 MB stops reading at 8 MB, even without a Content-Length', async () => {
  let pulled = 0;
  useFetch((async () => {
    const chunk = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        if (pulled > 40) c.close();
        else c.enqueue(chunk);
      },
    });
    return new Response(body);
  }) as unknown as typeof fetch);
  await assert.rejects(readSheet(opts({ url: 'https://files.example.org/huge/book.xlsx' }), now, 'en'), /larger than 8 MB/);
  assert.ok(pulled <= 10, `read ${pulled} MB`);
});

test('~ in a file’s path is the home folder on every system (the SDK’s expandPath)', async () => {
  const home = mkdtempSync(join(tmpdir(), 'kiosko-home-'));
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  try {
    copyFileSync(new URL('./fixtures/google-class-data.csv', import.meta.url), join(home, 'class.csv'));
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    const s = await readSheet(opts({ from: 'file', path: '~/class.csv' }), now, 'en');
    assert.equal(s.rows.length, 30);
  } finally {
    process.env.HOME = before.HOME;
    if (before.USERPROFILE === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = before.USERPROFILE;
    rmSync(home, { recursive: true, force: true });
  }
});

test('a link to nothing, or to a sheet not shared: what to check', async () => {
  recorded(() => new Response('<html>Not Found</html>', { status: 404 }));
  await assert.rejects(readSheet(opts({ url: `https://docs.google.com/spreadsheets/d/${ID}y/edit` }), now, 'en'), (err: HttpError) => {
    assert.equal(err.status, 404);
    assert.match(err.message, /^HTTP 404 from docs\.google\.com: is the link right, and the sheet shared/);
    assert.ok(!err.message.includes(ID) && !err.url.includes(ID));
    return true;
  });
});

test('429: the host rests until it says, nothing is asked meanwhile, and the error keeps no address', async () => {
  const asked = recorded(() => new Response('slow down', { status: 429, headers: { 'retry-after': '600' } }));
  const url = 'https://busy.example.net/data/secret-token-123/sheet.csv';
  await assert.rejects(readSheet(opts({ url }), now, 'en'), (err: HttpError) => {
    assert.equal(err.status, 429);
    assert.ok(err.retryAt && err.retryAt > Date.now());
    assert.ok(!err.message.includes('secret-token-123'));
    assert.equal(err.url, 'busy.example.net');
    return true;
  });
  await assert.rejects(readSheet(opts({ url }), now, 'en'), /asked to wait/);
  assert.equal(asked.length, 1);
  // The .xlsx downloads too.
  const xl = recorded(() => new Response('', { status: 503, headers: { 'retry-after': '120' } }));
  const xurl = 'https://busy2.example.net/k/secret-token-456/book.xlsx';
  await assert.rejects(readSheet(opts({ url: xurl }), now, 'en'), (err: HttpError) => err.status === 503 && !err.message.includes('secret-token-456'));
  await assert.rejects(readSheet(opts({ url: xurl }), now + 60_000, 'en'), /asked to wait/);
  assert.equal(xl.length, 1);
});

test('a bad link: the message quotes no part of it', async () => {
  useFetch(((input: string) => Promise.reject(new TypeError(`Failed to parse URL from ${input}`))) as unknown as typeof fetch);
  await assert.rejects(readSheet(opts({ url: 'https://exa mple/secret-token-789' }), now, 'en'), (err: Error) => !err.message.includes('secret-token-789'));
  const e = scrubbed(new Error('boom at https://x.test/k/abc'), ['https://x.test/k/abc']);
  assert.equal(e.message, 'boom at <link>');
});

test('a file on this computer: read, then read again only when it changes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kiosko-sheet-'));
  try {
    const path = join(dir, 'class.csv');
    copyFileSync(new URL('./fixtures/google-class-data.csv', import.meta.url), path);
    const a = await readSheet(opts({ from: 'file', path }), now, 'en');
    assert.equal(a.rows.length, 30);
    assert.equal(a.from, 'class.csv');
    const b = await readSheet(opts({ from: 'file', path }), now + 1000, 'en');
    assert.equal(b.rows, a.rows, 'the same rows: not read again');
    writeFileSync(path, 'Name;Score\nAnn;5\nBob;7\n');
    utimesSync(path, new Date(now + 5000), new Date(now + 5000));
    const c = await readSheet(opts({ from: 'file', path }), now + 2000, 'es');
    assert.deepEqual(c.columns, ['Name', 'Score']);
    assert.equal(c.rows.length, 2);
    // An .xlsx file, its second tab.
    const x = join(dir, 'europe.xlsx');
    copyFileSync(new URL('./fixtures/owid-europe.xlsx', import.meta.url), x);
    const s = await readSheet(opts({ from: 'file', path: x, sheet: 'Summary' }), now, 'en');
    assert.equal(cellAt(s, 'B1'), 10);
    await assert.rejects(readSheet(opts({ from: 'file', path: join(dir, 'nope.csv') }), now, 'en'), /^Error: nope\.csv: no such file$/);
    await assert.rejects(readSheet(opts({ from: 'file', path: '' }), now, 'en'), /no file chosen/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the source: shared, one profile per sheet, polite interval, columns to choose from', () => {
  assert.equal(tableSource.id, 'table');
  assert.equal(tableSource.profiles, true);
  assert.ok(tableSource.intervalMs! >= 5 * 60_000);
  assert.ok(tableSource.minIntervalMs! >= 30_000);
  const demo = tableSource.demo!({ now, locale: 'es' });
  const columns = tableSource.choices!.columns!(demo, { locale: 'es', t: () => '' });
  assert.deepEqual(columns.map((c) => c.label), ['Equipo (A)', 'Km (B)', 'Recaudado (C)', 'Corredores (D)']);
  // The link is a secret: never shown back, never logged.
  assert.equal(sourceOptions.props.url.secret, true);
});
