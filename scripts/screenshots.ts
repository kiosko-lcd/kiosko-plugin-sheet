/**
 * The pictures of the README and the store (docs/*.png), painted by Kiosko's
 * own compositor with the widgets' samples (a made-up charity run), at the
 * sizes panels have: a card per widget, a 1920×462 bar, a small tile and a
 * Kindle page in the e-ink theme.
 *
 *   node --conditions=source scripts/screenshots.ts [folder]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Registry, composeWidget, normalize } from '@kiosko/core';
import { themeById } from '@kiosko/sdk';
import core from '@kiosko/plugin-core';
import plugin from '../src/index.ts';
import { demoColumn } from '../src/demo.ts';

const registry = new Registry();
registry.add(core);
registry.add(plugin);
process.env.TZ ??= 'Europe/Madrid';
const now = Date.parse('2026-12-09T11:47:00');
const out = new URL(process.argv[2] ? `file://${process.argv[2].replace(/\/?$/, '/')}` : '../docs/', import.meta.url);
mkdirSync(out, { recursive: true });

const km = (locale: string) => demoColumn('km', locale);
const shots: [string, string, number, number, string, string, Record<string, unknown>?][] = [
  ['goal.png', 'sheet/goal', 360, 200, 'en', 'midnight'],
  ['table.png', 'sheet/table', 480, 280, 'en', 'midnight'],
  ['ranking.png', 'sheet/ranking', 360, 260, 'en', 'midnight'],
  ['goal-limit.png', 'sheet/goal', 360, 200, 'es', 'graphite', { column: km('es'), pick: 'sum', goal: 2500, goalIs: 'limit', suffix: ' km', label: 'Km (presupuesto)' }],
  ['table-bar.png', 'sheet/table', 1920, 462, 'de', 'midnight'],
  ['goal-small.png', 'sheet/goal', 200, 100, 'zh-Hans', 'graphite'],
  ['ranking-kindle.png', 'sheet/ranking', 600, 800, 'en', 'ink'],
];
for (const [file, type, width, height, locale, themeId, options] of shots) {
  const cfg = normalize({ locale, theme: themeId });
  const r = composeWidget({ cfg, registry, theme: themeById(themeId), type, width, height, now, ...(options ? { options } : {}) });
  writeFileSync(new URL(file, out), r.canvas.toBuffer('image/png'));
  console.log(new URL(file, out).pathname);
}
