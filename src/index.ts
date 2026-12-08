/**
 * A spreadsheet on the panel: a Google Sheet (shared by link or published),
 * a .csv or .xlsx on the web, or a file on this computer, as a big number
 * with its goal, a short table or a ranking. One shared source per sheet
 * (profiles), read every few minutes while a widget shows it.
 */
import { definePlugin } from '@kiosko/sdk';
import { goal } from './goal.ts';
import { table } from './grid.ts';
import { L, LANGUAGES } from './i18n.ts';
import { ranking } from './ranking.ts';
import { tableSource } from './source.ts';
import { VERSION } from './version.ts';

export { goal } from './goal.ts';
export { table } from './grid.ts';
export { ranking } from './ranking.ts';
export { tableSource } from './source.ts';

export default definePlugin({
  id: 'sheet',
  name: L('Spreadsheet', 'Hoja de cálculo', 'Tabellen', '电子表格', '試算表'),
  version: VERSION,
  description: L(
    'A Google Sheet, an Excel or CSV file, on the web or on this computer, as a big number with its goal, a short table or a ranking. No account needed for Google Sheets shared by link.',
    'Una hoja de Google Sheets, un Excel o un CSV, en la web o en este equipo, como cifra grande con su objetivo, tabla corta o clasificación. Sin cuenta para las hojas de Google compartidas por enlace.',
    'Ein Google Sheet, eine Excel- oder CSV-Datei, im Netz oder auf diesem Rechner, als große Zahl mit Ziel, kurze Tabelle oder Rangliste. Ohne Konto für per Link freigegebene Google Sheets.',
    '把 Google 表格、Excel 或 CSV 文件（网上的或本机的）显示为带目标的大数字、简短表格或排行榜。通过链接共享的 Google 表格无需账号。',
    '把 Google 試算表、Excel 或 CSV 檔案（網路上的或本機的）顯示為帶目標的大數字、簡短表格或排行榜。透過連結共用的 Google 試算表無需帳號。',
  ),
  author: 'Loksly',
  license: 'MIT',
  homepage: 'https://github.com/kiosko-lcd/kiosko-plugin-sheet#readme',
  repository: 'https://github.com/kiosko-lcd/kiosko-plugin-sheet',
  icon: 'sheet',
  sdk: '^0.2.12',
  platforms: ['linux', 'darwin', 'win32'],
  languages: LANGUAGES,
  // The link the user types (Google Sheets, a file on the web) and the file the user picks: nothing else.
  permissions: { network: ['user'], files: ['user'] },
  resources: {
    // Measured: 23 MB with the sample, all three widgets (kiosko plugins check --resources).
    memoryMb: 40,
    cpu: 'low',
    note: L(
      'The sheet stays in memory while a widget shows it (at most 5,000 rows): a few hundred take little. Reading a large .xlsx takes more for a moment: about 100 MB for one of 3 MB (20,000 rows).',
      'La hoja se queda en memoria mientras un widget la muestra (5.000 filas como mucho): unos cientos ocupan poco. Leer un .xlsx grande ocupa más durante un momento: unos 100 MB para uno de 3 MB (20.000 filas).',
      'Die Tabelle bleibt im Speicher, solange ein Widget sie zeigt (höchstens 5.000 Zeilen): ein paar hundert brauchen wenig. Eine große .xlsx zu lesen braucht kurz mehr: etwa 100 MB für eine mit 3 MB (20.000 Zeilen).',
      '有小组件显示时表格保存在内存中（最多 5,000 行）：几百行占用很少。读取大型 .xlsx 时会短暂占用更多：3 MB（20,000 行）的文件约 100 MB。',
      '有小工具顯示時試算表保存在記憶體中（最多 5,000 列）：幾百列佔用很少。讀取大型 .xlsx 時會短暫佔用更多：3 MB（20,000 列）的檔案約 100 MB。',
    ),
  },
  sources: [tableSource],
  widgets: [goal, table, ranking],
});
