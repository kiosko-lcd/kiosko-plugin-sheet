# kiosko-plugin-sheet

A spreadsheet on the panel: a **Google Sheet**, an **Excel** (.xlsx) or **CSV** file, on the web or on this computer, as a **big number with its goal** (sales against the month's target, a budget and what's left of it), a **short table** or a **ranking**. No account and no key for a Google Sheet shared by link.

A plugin for [Kiosko](https://github.com/kiosko-lcd/kiosko), the widget mosaic for small USB LCD panels.

![A table on a 1920×462 bar, in German](docs/table-bar.png)

## Install

In Kiosko, **Plugins → Install from npm** → `kiosko-plugin-sheet`, then restart Kiosko. Or from a terminal:

```sh
npm install --prefix ~/.config/kiosko/plugins kiosko-plugin-sheet
```

(macOS: `~/Library/Application Support/Kiosko/plugins`, Windows: `%APPDATA%\Kiosko\plugins`.)

## Your sheet

The sheet is set once in **Settings → Data sources → Sheet**, and every widget of the plugin reads it from there. Each sheet you want on the panel is a **profile** of that source (**+ Profile**: "Sales", "Running club"…), and each widget picks one in its inspector.

**A Google Sheet**, either way:

- **Shared by link**: in the sheet, **Share → General access → Anyone with the link (Viewer)**, then **Copy link** and paste it in **Link**. The tab that is open when you copy it (the `#gid=` in the address) is the one read.
- **Published to the web**: **File → Share → Publish to web**, choose the tab (or "Entire document" for the first), **Publish**, and paste the link it gives.

Either link is as good as a password: whoever has it can read the sheet. The option is a secret, as Kiosko keeps passwords and tokens, and the plugin's messages name only the host.

**A file on the web**: the link of a `.csv` or `.xlsx` (a download link, not a page that shows it: Dropbox's ends in `?dl=1`, not `?dl=0`). A link that answers a web page says so on the tile instead of painting the page.

**A file on this computer**: **Where the sheet is → A file on this computer**, and its path in **File** (`~/Documents/sales.xlsx`). It is read again only when it changes: save it in Excel or LibreOffice and the panel follows.

| Option | |
|---|---|
| Where the sheet is | A link (default) or a file on this computer. |
| Link | As above. Secret. |
| File | A `.csv` or `.xlsx`. |
| Tab of an .xlsx | Its name. Empty: the first. (For a Google Sheet, the tab is in the link.) |
| Rows above the column names | A title or notes at the top of the sheet: how many rows to skip. 0 by default. |
| Decimals written with | For numbers written as text in a CSV, where `1,234` could be a thousand or one point two: as in Kiosko's language (default), a point or a comma. |

The first row (after the ones skipped) names the columns; widgets pick columns by that name or by their letter (`C`). Numbers are read the way people write them: `1,234.5`, `1.234,5`, `1 234,5`, `12%`, `$3,400`, `7,50 €`, `EUR 12`, `12 kg`, `(3)` for −3. Only a currency, `%` or a unit goes with the number: `Aula 3`, `Jan 2025` or `ID-123` are names, not numbers, so a column of them is never taken for the numbers. An `.xlsx` saved by Excel, LibreOffice or Google keeps the results of its formulas, and those are what is read.

## What it does on your machine

- **Internet**: only the link you type, and only while one of its widgets is on a screen: once every 5 minutes (you can set it in Settings → Data sources, not under 30 seconds). Every widget showing the same sheet shares that one read. Nothing about you is sent: the requests name the plugin and Kiosko. A read asks only whether the sheet changed (ETag, Last-Modified) when the host says how; the same sheet doesn't paint the tiles again. If the host answers 429 or 503, it waits as long as asked.
- **Files**: only the file you choose, read again when its size or time changes. Nothing is written to disk.
- **Memory**: the sheet stays in memory while a widget shows it, at most 5,000 rows and 60 columns (the rest is counted, as "+N more"), and the cells A1 to BH1000 for cells by name. A download or a file is read up to 8 MB: past that it stops reading. The last 16 sheets read are kept (several profiles), the oldest forgotten first.

## Widgets

The names of columns, teams or people are as the sheet writes them (not translated); everything else is in your language.

### Number with a goal — `sheet/goal`

One number of the sheet, big: **a cell** (`B2`: a total the sheet works out) or, from a column, **the last** value (default), the first, the sum, the average, the largest, the smallest or how many rows have one. With a **goal**: the share of it, what is left ("2,920 € to go") and a bar, green when reached. A goal can be a **limit** instead (a budget): the bar turns amber from 90 % and red past it, with how much over.

| Option | |
|---|---|
| Cell | A cell by its name (`B2`), from A1 to BH1000; one past that says so on the tile. Empty: a value of the column below. |
| Column | By name or letter. Empty: the first column with numbers. |
| Which value of it | The last one, the first one, the sum, the average, the largest, the smallest, how many rows have one. |
| Goal | A number (0: none). |
| Goal from a cell | Advanced: a cell like `C2` instead. |
| The goal is | A target to reach (default) or a limit to stay under. |
| Label | Empty: the column's name. |
| Before the number, After the number | A currency or a unit: `$`, ` €`, ` km`. |
| Decimals | 0. |

![Raised against a goal](docs/goal.png) ![Over a limit, in Spanish](docs/goal-limit.png) ![Small, in Chinese](docs/goal-small.png)

### Table — `sheet/table`

A few rows of the sheet: the columns you choose or as many as fit from the left, sorted by one of them if you like (numbers as numbers, empty cells last), numbers on the right in your language, and "+N more" for the rest. A number with more decimals than asked is rounded; whole numbers in a column called "Year" keep no thousands mark.

| Option | |
|---|---|
| Columns | By name or letter, in the order to show them. Empty: from the left, as many as fit. |
| Sort by | A column. Empty: as in the sheet. |
| Order | Largest first (default) or smallest first. |
| Rows, Row layout | How many, and how each row is laid out, as in every Kiosko list. |
| Decimals | 2 at most. |

![A table sorted by kilometres](docs/table.png)

### Ranking — `sheet/ranking`

The rows ranked by a number, each with a bar as long as its share of the first, the leader picked out: sales by person, points by team, steps by family member. Rows with the same name add up (one row per week and person, ranked by person).

| Option | |
|---|---|
| Names from | A column. Empty: the first with text. |
| Ranked by | A column of numbers. Empty: the first. |
| Order | Largest first (default) or smallest first. |
| Rows, Row layout | As in every Kiosko list. |
| Before the number, After the number, Decimals | As above. |

![A ranking](docs/ranking.png) ![On a Kindle page, in the e-ink theme](docs/ranking-kindle.png)

The pictures above are the samples the gallery and the store show too: a made-up charity run.

## Not included

- **Airtable**: it needs a personal token and an account; left for later.
- **Google Sheets that are not shared**: reading them would need signing in with Google. Share by link or publish to the web instead; the plugin says so if it gets a sign-in page.
- **Formulas**: they are not worked out; the results the file keeps are read (see above).

## Tested against

- **Recorded files** (src/fixtures): Google's CSV and .xlsx exports of its public example sheet, a CSV of Our World in Data and an .xlsx made from it with a title row, dates and a second tab. The readers (CSV with quotes, line breaks, BOM, `;` and tabs; numbers as people write them; cells by name), the links (shared, published, export), the source with those answers (the request asked, its User-Agent, a sign-in page, 429 and 503 and the wait after them, no trace of the link in any error) and a file read again only when it changes; every widget at every size, language and theme, with the sample, with real data and with long names and numbers, painting inside its box.
- **A Kiosko 0.2.29 sandbox**, live, the plugin isolated in its own process: a public Google Sheet by its link, the Our World in Data CSV by its link (all its countries ranked), and on disk an .xlsx (a tab with a title row, on a 1920×462 bar in two blocks, and a cell of its second tab) and a CSV changed while it ran (the goal followed it within the interval).

## Develop

Standalone, `npm install` here is enough. Next to a Kiosko checkout with `npm run dev:link`
(as the CI does), Kiosko's install doesn't fetch this plugin's own dependency: run
`npm install --no-save read-excel-file@9` in the Kiosko folder once.

```sh
npm install
npm test        # readers, links, the source against recorded files, every widget at many sizes
npm run check   # types
npm run build   # dist/index.js, read-excel-file bundled
```

## Licence

MIT. Bundled libraries, recorded files and credits: see [NOTICE](NOTICE).
