/**
 * The `sheet/table` source: one sheet, read every few minutes while a
 * widget shows it, shared by every widget that reads it. With profiles, one
 * per sheet. From a link (Google Sheets, or a .csv or .xlsx on the web) or
 * a file on this computer (read again only when it changes).
 */
import { readFile, stat } from 'node:fs/promises';
import { createHttp, defineSource, expandPath, HttpError, retryAtOf, t, type HttpClient } from '@kiosko/sdk';
import { L } from './i18n.ts';
import { dataUrl, looksXlsx, shownLink } from './links.ts';
import { letters, parseCsv, toTable, type Table } from './table.ts';
import { demoTable } from './demo.ts';
import { isXlsx, readXlsx } from './xlsx.ts';
import { AGENT, USER_AGENT } from './version.ts';

export const TABLE = 'sheet/table';

/** The largest download or file read: a sheet for a panel is far smaller. */
export const MAX_BYTES = 8 * 1024 * 1024;

/**
 * The sheet as the widgets get it. No time of reading: a read that finds the
 * same sheet gives the same data, and nothing is painted again.
 */
export interface SheetData extends Table {
  /** Where from, for the corner: `docs.google.com`, `ventas.xlsx`. */
  from: string;
  /** The sheet's numbers write decimals with this mark (the option, or the language's). */
  decimal: '.' | ',';
}

export const sourceOptions = t.object({
  from: t.enum(['link', 'file'] as const, {
    default: 'link',
    label: L('Where the sheet is', 'Dónde está la hoja', 'Wo die Tabelle ist', '表格位置', '表格位置'),
    labels: {
      link: L('A link (Google Sheets, or a .csv or .xlsx on the web)', 'Un enlace (Google Sheets, o un .csv o .xlsx en la web)', 'Ein Link (Google Sheets oder eine .csv/.xlsx im Netz)', '链接（Google 表格，或网上的 .csv、.xlsx）', '連結（Google 試算表，或網路上的 .csv、.xlsx）'),
      file: L('A file on this computer (.csv or .xlsx)', 'Un fichero de este equipo (.csv o .xlsx)', 'Eine Datei auf diesem Rechner (.csv oder .xlsx)', '本机上的文件（.csv 或 .xlsx）', '本機上的檔案（.csv 或 .xlsx）'),
    },
  }),
  url: t.string({
    secret: true,
    format: 'url',
    risk: 'network',
    placeholder: 'https://docs.google.com/spreadsheets/d/…',
    label: L('Link', 'Enlace', 'Link', '链接', '連結'),
    help: L(
      'Google Sheets: the sheet’s address when it is shared with “anyone with the link”, or its link under File → Share → Publish to web. The tab shown in the address is the one read. Or the link of a .csv or .xlsx file. Treat it like a password: whoever has it can read the sheet.',
      'Google Sheets: la dirección de la hoja si está compartida con «cualquier persona con el enlace», o su enlace en Archivo → Compartir → Publicar en la web. Se lee la pestaña de la dirección. O el enlace de un fichero .csv o .xlsx. Trátalo como una contraseña: quien lo tenga puede leer la hoja.',
      'Google Sheets: die Adresse der Tabelle, wenn sie für „Jeder mit dem Link“ freigegeben ist, oder ihr Link unter Datei → Freigeben → Im Web veröffentlichen. Gelesen wird das Tabellenblatt aus der Adresse. Oder der Link einer .csv- oder .xlsx-Datei. Behandle ihn wie ein Passwort: Wer ihn hat, kann die Tabelle lesen.',
      'Google 表格：表格设为“知道链接的任何人”时的地址，或“文件 → 共享 → 发布到网络”中的链接。读取地址中的那个工作表。也可以是 .csv 或 .xlsx 文件的链接。请像密码一样保管：有链接的人都能读取表格。',
      'Google 試算表：試算表設為「知道連結的任何人」時的網址，或「檔案 → 共用 → 發布到網路」中的連結。讀取網址中的那個工作表。也可以是 .csv 或 .xlsx 檔案的連結。請像密碼一樣保管：有連結的人都能讀取試算表。',
    ),
  }),
  path: t.string({
    format: 'path',
    risk: 'path',
    placeholder: '~/Documents/sales.xlsx',
    label: L('File', 'Fichero', 'Datei', '文件', '檔案'),
    help: L('A .csv or .xlsx file. It is read again when it changes.', 'Un fichero .csv o .xlsx. Se vuelve a leer cuando cambia.', 'Eine .csv- oder .xlsx-Datei. Sie wird neu gelesen, wenn sie sich ändert.', '.csv 或 .xlsx 文件。文件改变时会重新读取。', '.csv 或 .xlsx 檔案。檔案改變時會重新讀取。'),
  }),
  sheet: t.string({
    advanced: true,
    label: L('Tab of an .xlsx', 'Pestaña de un .xlsx', 'Blatt einer .xlsx', '.xlsx 的工作表', '.xlsx 的工作表'),
    help: L('Its name. Empty: the first.', 'Su nombre. Vacío: la primera.', 'Sein Name. Leer: das erste.', '工作表名称。留空：第一个。', '工作表名稱。留空：第一個。'),
  }),
  skipRows: t.integer({
    min: 0,
    max: 50,
    advanced: true,
    label: L('Rows above the column names', 'Filas encima de los nombres de columna', 'Zeilen über den Spaltennamen', '列名上方的行数', '欄名上方的列數'),
    help: L('A title or notes at the top: how many rows to skip before the row that names the columns.', 'Un título o notas arriba: cuántas filas saltar antes de la fila que nombra las columnas.', 'Ein Titel oder Notizen oben: wie viele Zeilen vor der Zeile mit den Spaltennamen übersprungen werden.', '顶部有标题或备注时：在列名行之前跳过几行。', '頂部有標題或備註時：在欄名列之前跳過幾列。'),
  }),
  decimal: t.enum(['auto', '.', ','] as const, {
    advanced: true,
    label: L('Decimals written with', 'Decimales escritos con', 'Dezimalzeichen', '小数点符号', '小數點符號'),
    labels: {
      auto: L('As in Kiosko’s language', 'Como en el idioma de Kiosko', 'Wie in Kioskos Sprache', '按 Kiosko 的语言', '依 Kiosko 的語言'),
      '.': L('A point: 1,234.5', 'Un punto: 1,234.5', 'Punkt: 1,234.5', '小数点：1,234.5', '小數點：1,234.5'),
      ',': L('A comma: 1.234,5', 'Una coma: 1.234,5', 'Komma: 1.234,5', '逗号：1.234,5', '逗號：1.234,5'),
    },
    help: L('Only for numbers written as text in a CSV, where 1,234 could be either.', 'Solo para números escritos como texto en un CSV, donde 1,234 puede ser cualquiera de los dos.', 'Nur für Zahlen als Text in einer CSV, wo 1,234 beides sein kann.', '仅用于 CSV 中以文本写成的数字（1,234 可能是两种意思）。', '僅用於 CSV 中以文字寫成的數字（1,234 可能是兩種意思）。'),
  }),
});
export type SourceOptions = typeof sourceOptions.default;

/** The decimal mark of a language: a comma in most of Europe, a point in English and Chinese. */
export function decimalOf(o: Pick<SourceOptions, 'decimal'>, locale: string): '.' | ',' {
  if (o.decimal === '.' || o.decimal === ',') return o.decimal;
  return new Intl.NumberFormat(locale).format(1.5).includes(',') ? ',' : '.';
}

let http: HttpClient = createHttp({ agent: AGENT });
/** For the tests: answers from recorded files. */
export function useFetch(f: typeof fetch): void {
  http = createHttp({ agent: AGENT, fetch: f });
  fetchBytes = f;
}
let fetchBytes: typeof fetch = (...a) => fetch(...a);
/** Hosts that asked us to wait (429, 503), for the .xlsx downloads (createHttp keeps its own). */
const resting = new Map<string, number>();

/** The validators of an answer (ETag, Last-Modified), to ask next time only whether it changed. */
interface Validators {
  etag?: string;
  modified?: string;
}

/** The body of `res`, or an error as soon as it passes `max` bytes (without reading the rest). */
async function limitedBytes(res: Response, max: number, tooBig: () => Error): Promise<Uint8Array> {
  if (!res.body) {
    const all = new Uint8Array(await res.arrayBuffer());
    if (all.byteLength > max) throw tooBig();
    return all;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** An .xlsx from the web, as bytes, at most `MAX_BYTES`; null when it hasn't changed since `kept` (304). */
async function getBytes(url: string, now: number, signal: AbortSignal | undefined, kept: Validators | undefined): Promise<(Validators & { bytes: Uint8Array }) | null> {
  const host = shownLink(url);
  const until = resting.get(host);
  if (until && until > now) throw new HttpError(`${host} asked to wait until ${new Date(until).toISOString()}`, { status: 429, url, retryAt: until });
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
  if (kept?.etag) headers['If-None-Match'] = kept.etag;
  if (kept?.modified) headers['If-Modified-Since'] = kept.modified;
  const res = await fetchBytes(url, { headers, ...(signal ? { signal } : {}) });
  if (res.status === 304 && kept) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  if (res.status === 429 || res.status === 503) {
    const at = retryAtOf(res.headers, now) ?? now + 5 * 60_000;
    resting.set(host, at);
    throw new HttpError(`HTTP ${res.status} from ${host}: rate-limited until ${new Date(at).toISOString()}`, { status: res.status, url, retryAt: at });
  }
  if (!res.ok) throw new HttpError(`HTTP ${res.status} from ${host}`, { status: res.status, url });
  const tooBig = () => new HttpError(`${host}: the file is larger than ${MAX_BYTES >> 20} MB`, { status: res.status, url });
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) {
    await res.body?.cancel().catch(() => {});
    throw tooBig();
  }
  const bytes = await limitedBytes(res, MAX_BYTES, tooBig);
  const etag = res.headers.get('etag') ?? undefined;
  const modified = res.headers.get('last-modified') ?? undefined;
  return { bytes, ...(etag ? { etag } : {}), ...(modified ? { modified } : {}) };
}

/** Sheets kept at most of each kind (several profiles, files chosen and changed): the least recently read go first. */
const KEEP = 16;
function remember<V>(m: Map<string, V>, key: string, value: V): void {
  m.delete(key);
  m.set(key, value);
  while (m.size > KEEP) m.delete(m.keys().next().value!);
}

/** A local file's last read, by path: read again only when its size or time changes. */
const files = new Map<string, { key: string; table: Table }>();
/** An .xlsx link's last read, by link, tab and rows skipped: asked again only whether it changed. */
const remote = new Map<string, Validators & { table: Table }>();

/** A web page (a sign-in page, a file host's page about the file) instead of the data. */
export const isWebPage = (text: string) => /^\s*(?:<!--[\s\S]*?-->\s*)?<(?:!doctype\s+html|html|head|body)\b/i.test(text.slice(0, 1024));

/** The words when a link sends a web page instead of the sheet. */
const webPageError = (from: string) => new Error(`${from} answered a web page, not the sheet: is it shared with “anyone with the link”, or published? (A Dropbox or OneDrive link must be its download link.)`);

/** Bytes to a table: an .xlsx, or else CSV text. `page`: the error for a web page instead. */
async function fromBytes(bytes: Uint8Array, o: SourceOptions, page: () => Error): Promise<Table> {
  if (isXlsx(bytes)) return toTable(await readXlsx(bytes, o.sheet), o.skipRows);
  const text = new TextDecoder().decode(bytes);
  if (isWebPage(text)) throw page();
  return toTable(parseCsv(text), o.skipRows);
}

/** Reads the sheet the options say. Throws with a message that names no secret (the link's host at most). */
export async function readSheet(o: SourceOptions, now: number, locale: string, signal?: AbortSignal): Promise<SheetData> {
  const decimal = decimalOf(o, locale);
  if (o.from === 'file') {
    const path = expandPath(o.path.trim());
    if (!path) throw new Error('no file chosen');
    const name = path.split(/[\\/]/).pop() ?? path;
    const s = await stat(path).catch((err: NodeJS.ErrnoException) => {
      throw new Error(err.code === 'ENOENT' ? `${name}: no such file` : err.code === 'EACCES' ? `${name}: not allowed to read it` : `${name}: ${err.code ?? err.message}`);
    });
    if (s.size > MAX_BYTES) throw new Error(`${name}: larger than ${MAX_BYTES >> 20} MB`);
    const key = `${s.size}:${s.mtimeMs}:${o.sheet}:${o.skipRows}`;
    const kept = files.get(path);
    if (kept?.key === key) {
      remember(files, path, kept);
      return { ...kept.table, from: name, decimal };
    }
    const table = await fromBytes(new Uint8Array(await readFile(path, { signal })), o, () => new Error(`${name} is a web page, not a sheet`));
    remember(files, path, { key, table });
    return { ...table, from: name, decimal };
  }
  const link = o.url.trim();
  if (!link) throw new Error('no link set');
  const url = dataUrl(link);
  const from = shownLink(url);
  try {
    if (looksXlsx(url)) {
      const key = `${url}\n${o.sheet}\n${o.skipRows}`;
      const kept = remote.get(key);
      const got = await getBytes(url, now, signal, kept);
      if (!got) {
        remember(remote, key, kept!);
        return { ...kept!.table, from, decimal };
      }
      // A link that sends a web page (a Dropbox or OneDrive page, a sheet not shared): the same words as for a CSV.
      const table = await fromBytes(got.bytes, o, () => webPageError(from));
      if (got.etag || got.modified) remember(remote, key, { ...(got.etag ? { etag: got.etag } : {}), ...(got.modified ? { modified: got.modified } : {}), table });
      else remote.delete(key);
      return { ...table, from, decimal };
    }
    const r = await http.text(url, { maxBytes: MAX_BYTES, ...(signal ? { signal } : {}) });
    // A Google Sheet not shared, or a sign-in page instead of the data.
    if (isWebPage(r.data)) throw webPageError(from);
    return { ...toTable(parseCsv(r.data), o.skipRows), from, decimal };
  } catch (err) {
    // Not there, or not for everyone: what to check, in plain words.
    if (err instanceof HttpError && [401, 403, 404].includes(err.status) && err.retryAt === undefined) {
      throw new HttpError(`HTTP ${err.status} from ${from}: is the link right, and the sheet shared with “anyone with the link” or published?`, { status: err.status, url: from });
    }
    throw scrubbed(err, [link, url]);
  }
}

/** An error with no trace of the link (some messages, like a bad address's, quote it whole): the link is as good as a password. */
export function scrubbed(err: unknown, secrets: string[]): Error {
  const e = err instanceof Error ? err : new Error(String(err));
  let message = e.message;
  for (const s of secrets) if (s) message = message.split(s).join('<link>');
  // An HttpError carries the address too: only its host stays.
  if (e instanceof HttpError) return new HttpError(message, { status: e.status, url: shownLink(e.url), ...(e.retryAt !== undefined ? { retryAt: e.retryAt } : {}) });
  return message === e.message ? e : new Error(message);
}

export const tableSource = defineSource({
  id: 'table',
  name: L('Sheet', 'Hoja de cálculo', 'Tabelle', '表格', '試算表'),
  description: L(
    'A sheet from Google Sheets, a .csv or .xlsx on the web, or a file on this computer. Read every few minutes while a widget shows it; a file, only when it changes. One profile per sheet.',
    'Una hoja de Google Sheets, un .csv o .xlsx en la web, o un fichero de este equipo. Se lee cada pocos minutos mientras un widget la muestra; un fichero, solo cuando cambia. Un perfil por hoja.',
    'Eine Tabelle aus Google Sheets, eine .csv oder .xlsx im Netz oder eine Datei auf diesem Rechner. Alle paar Minuten gelesen, solange ein Widget sie zeigt; eine Datei nur, wenn sie sich ändert. Ein Profil pro Tabelle.',
    '来自 Google 表格、网上的 .csv 或 .xlsx，或本机文件的表格。有小组件显示时每隔几分钟读取一次；本机文件仅在改变时读取。每个表格一个配置。',
    '來自 Google 試算表、網路上的 .csv 或 .xlsx，或本機檔案的試算表。有小工具顯示時每隔幾分鐘讀取一次；本機檔案僅在改變時讀取。每個試算表一個設定檔。',
  ),
  profiles: true,
  options: sourceOptions,
  intervalMs: 5 * 60_000,
  minIntervalMs: 30_000,
  timeoutMs: 60_000,
  read: (ctx) => readSheet(ctx.options, ctx.now, ctx.locale, ctx.signal),
  demo: ({ now, locale }) => demoTable(now, locale),
  choices: {
    columns: (d) => d.columns.map((c, i) => ({ value: c, label: c === letters(i) ? c : `${c} (${letters(i)})` })),
  },
});

/** The sheet a widget reads, if there is one yet. */
export const sheetOf = (sources: Record<string, unknown>) => sources[TABLE] as SheetData | undefined;
