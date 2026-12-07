/**
 * What the gallery shows: a made-up charity run, eight teams with the
 * kilometres they ran and the money they raised, in the screen's language.
 */
import type { SheetData } from './source.ts';
import { L, langOf, pick } from './i18n.ts';

export const DEMO_COLUMNS = {
  team: L('Team', 'Equipo', 'Team', '队伍', '隊伍'),
  km: L('Km', 'Km', 'Km', '公里', '公里'),
  raised: L('Raised', 'Recaudado', 'Gesammelt', '筹款', '籌款'),
  runners: L('Runners', 'Corredores', 'Läufer', '跑者', '跑者'),
};

const TEAMS: [string, number, number, number][] = [
  ['Alpha', 412.5, 1240, 14],
  ['Bravo', 388, 980, 12],
  ['Charlie', 455.2, 1510, 16],
  ['Delta', 201.7, 430, 7],
  ['Echo', 297.4, 760, 10],
  ['Foxtrot', 344.9, 1105, 11],
  ['Golf', 158.3, 365, 6],
  ['Hotel', 263, 690, 9],
];

/** A column of the sample, named in the screen's language. */
export const demoColumn = (key: keyof typeof DEMO_COLUMNS, locale: string) => pick(DEMO_COLUMNS[key], langOf(locale));

export function demoTable(now: number, locale: string): SheetData {
  const columns = (['team', 'km', 'raised', 'runners'] as const).map((k) => demoColumn(k, locale));
  const rows = TEAMS.map(([t, km, raised, n]) => [t, km, raised, n]);
  return { columns, rows, cut: 0, cells: [columns, ...rows], at: now, from: 'charity-run.xlsx', decimal: '.' };
}
