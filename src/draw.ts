/** Number formats, kept per language (making them at each paint costs memory), and small drawing helpers. */
import type { Graphics, RenderContext } from '@kiosko/sdk';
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
type TextOpts = Parameters<Ctx['kit']['drawTracked']>[4];

/**
 * How far a text's ink goes past where the kit puts it, in whole pixels: its
 * first letter before its start (a "T" or an "A" in some fonts) and its last
 * one past its width (a bold "t"). Measured with the font that paints it, as
 * each system paints with its own, and rounded up.
 */
export function overhang(g: Graphics, kit: Ctx['kit'], text: string, o: TextOpts): { left: number; right: number } {
  const chars = [...text];
  if (!chars.length) return { left: 0, right: 0 };
  const small = o.smallCaps === true && !kit.hasCjk(text);
  const measure = (ch: string) => {
    const lower = small && ch !== ch.toUpperCase() && ch === ch.toLowerCase();
    g.font = `${lower ? o.size * (o.capRatio ?? 0.76) : o.size}px "${o.family}"`;
    return g.measureText(small ? ch.toUpperCase() : ch);
  };
  g.save();
  const first = measure(chars[0]!);
  const last = measure(chars.at(-1)!);
  g.restore();
  return { left: Math.max(0, Math.ceil(first.actualBoundingBoxLeft)), right: Math.max(0, Math.ceil(last.actualBoundingBoxRight - last.width)) };
}

/**
 * A text from `x` (or, right-aligned, up to `x`), cut to `max` wide by its
 * ink rather than its advance, so a text on the tile's edge paints nothing
 * past it whatever the font.
 */
export function drawFitted(g: Graphics, kit: Ctx['kit'], text: string, x: number, y: number, max: number, o: TextOpts): number {
  const whole = overhang(g, kit, text, o);
  const shown = kit.truncate(g, text, Math.max(0, max - whole.left - whole.right), o);
  const ink = shown === text ? whole : overhang(g, kit, shown, o);
  return kit.drawTracked(g, shown, o.align === 'right' ? x - ink.right : x + ink.left, y, o);
}

/** Per font and size, how far each character's ink reaches before its start and past its width. */
const reaches = new Map<string, { left: number; right: number }>();

/** How far the ink of any of `text`'s characters reaches, at most, on each side, in whole pixels. */
export function inkReach(g: Graphics, text: string, family: string, size: number): { left: number; right: number } {
  if (reaches.size > 20_000) reaches.clear();
  let left = 0;
  let right = 0;
  g.save();
  g.font = `${size}px "${family}"`;
  for (const ch of new Set(text)) {
    if (/\s/.test(ch)) continue;
    const key = `${family}\u0000${size}\u0000${ch}`;
    let r = reaches.get(key);
    if (!r) {
      const m = g.measureText(ch);
      reaches.set(key, (r = { left: Math.max(0, m.actualBoundingBoxLeft), right: Math.max(0, m.actualBoundingBoxRight - m.width) }));
    }
    left = Math.max(left, r.left);
    right = Math.max(right, r.right);
  }
  g.restore();
  return { left: Math.ceil(left), right: Math.ceil(right) };
}


/** `{name}` in a text replaced by `vars.name`. */
export const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
