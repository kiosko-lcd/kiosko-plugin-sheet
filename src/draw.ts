/** Number formats, kept per language (making them at each paint costs memory), and small drawing helpers. */
import type { RenderContext } from '@kiosko/sdk';
import { textOf, toNumber, type Cell } from './table.ts';

const formats = new Map<string, Intl.NumberFormat>();

/** A number in the screen's language: `1,234.5`, `1.234,5`, `1 234,5`. */
export function formatNumber(n: number, locale: string, decimals: number): string {
  const key = `${locale}|${decimals}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals, minimumFractionDigits: 0 });
    formats.set(key, f);
  }
  return f.format(n);
}

/** A value with what goes before and after it (`$`, ` €`, ` km`). */
export const withUnit = (text: string, prefix: string, suffix: string) => `${prefix}${text}${suffix}`;

/** Column names that hold years: their whole numbers go without thousands marks (2025, not 2,025). */
const YEARS = /^(years?|año|años|ano|jahr|jahre|année|anno|年|年份|年度)$/i;
export const isYearColumn = (name: string) => YEARS.test(name.trim());

/**
 * A cell as shown: numbers in the screen's language (whole years as they
 * are); a number written as text, as written, unless it has more decimals
 * than asked (87.28814 → 87.29); the rest as written.
 */
export function cellText(v: Cell, locale: string, decimal: '.' | ',', decimals = 2, year = false): string {
  if (typeof v === 'number') return year && Number.isInteger(v) ? String(v) : formatNumber(v, locale, decimals);
  if (typeof v === 'string' && /^[+\-\u2212]?\d+[.,]\d+$/.test(v)) {
    const frac = v.length - Math.max(v.lastIndexOf('.'), v.lastIndexOf(',')) - 1;
    const n = toNumber(v, decimal);
    if (n !== undefined && frac > decimals) return formatNumber(n, locale, decimals);
  }
  return textOf(v);
}

/** Whether most of a column's shown cells are numbers (right-aligned). */
export const numeric = (cells: Cell[], decimal: '.' | ',') => {
  const filled = cells.filter((c) => c !== null);
  return filled.length > 0 && filled.filter((c) => toNumber(c, decimal) !== undefined).length >= filled.length * 0.6;
};

export type Ctx = RenderContext<any, any>;

/** `{name}` in a text replaced by `vars.name`. */
export const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
