/** Colour rules for a theme, the same as the backend's BrandingValidator, so a preview can warn before a bank uploads. */

export const MIN_CONTRAST = 4.5;
export const MIN_STATUS_DISTANCE = 20;
export const STATUS_COLOURS: Record<string, string> = { 'green (done)': '#2E7D32', 'amber (warning)': '#9A5B00', 'red (stopped)': '#B42318' };

export function isHex(c: string | null | undefined): c is string {
  return !!c && /^#[0-9a-f]{6}$/i.test(c);
}

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function lab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(lin);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 distance: below about 20 two colours read as "the same kind of colour". */
export function colourDistance(a: string, b: string): number {
  const [l1, a1, b1] = lab(a), [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export interface ThemeColours { navy: string; primary: string; primarySoft: string; accent: string; ground: string; }

/** Plain-language problems with a set of theme colours; empty when the theme is fine. */
export function colourProblems(c: ThemeColours): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(c)) if (!isHex(v)) out.push(`Colour ${k} must be a hex value like #1F6F78.`);
  if (out.length) return out;
  const need = (ratio: number, what: string) => {
    if (ratio < MIN_CONTRAST) out.push(`${what} is ${ratio.toFixed(2)}:1; it needs at least ${MIN_CONTRAST}:1. Use a darker colour.`);
  };
  need(contrast('#FFFFFF', c.primary), 'White text on the primary colour');
  need(contrast('#FFFFFF', c.navy), 'White text on the navy colour');
  need(contrast(c.primary, '#FFFFFF'), 'Primary links on white');
  need(contrast(c.navy, c.ground), 'Navy text on the page ground');
  for (const [name, s] of Object.entries(STATUS_COLOURS)) {
    const d = colourDistance(c.primary, s);
    if (d < MIN_STATUS_DISTANCE)
      out.push(`The primary colour is too close to the ${name} status colour (distance ${d.toFixed(0)}, needs ${MIN_STATUS_DISTANCE}). Pick a colour people will not read as a status.`);
  }
  return out;
}

/** A pale tint of a colour, used when a theme gives no primarySoft. */
export function tint(hex: string, amount = 0.88): string {
  const [r, g, b] = rgb(hex).map((c) => Math.round((c + (1 - c) * amount) * 255));
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
}
