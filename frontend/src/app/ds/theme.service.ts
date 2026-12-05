import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { colourProblems, ThemeColours, tint } from './contrast';
import { LocaleService } from './locale.service';

/** The theme a bank supplies; mirrors com.bank.trade.branding.Branding. */
export interface Branding {
  name: string;
  shortName?: string | null;
  nameAr?: string | null;
  shortNameAr?: string | null;
  tagline?: string | null;
  taglineAr?: string | null;
  /** Full logo image for light backgrounds; when absent the mark plus the name is shown. */
  logo?: string | null;
  /** Full logo image for the navy side bar. */
  logoOnDark?: string | null;
  /** Square symbol, also used as the browser tab icon. */
  mark?: string | null;
  colors: ThemeColours;
  fonts?: { latin?: string | null; arabic?: string | null; stylesheet?: string | null } | null;
  digits?: 'latn' | 'arab' | null;
  slipFooter?: string | null;
  smsSender?: string | null;
}

export const GOTANDEM: Branding = {
  name: 'GoTandem Trade Portal',
  shortName: 'GoTandem',
  nameAr: 'بوابة جو تاندم للتجارة',
  shortNameAr: 'جو تاندم',
  tagline: 'Two teams. One direction.',
  taglineAr: 'فريقان. اتجاه واحد.',
  logo: null,
  logoOnDark: null,
  mark: '/api/branding/assets/mark.svg',
  colors: { navy: '#0E2A3B', primary: '#1F6F78', primarySoft: '#E3F0F1', accent: '#C8963E', ground: '#F5F1E8' },
  fonts: { latin: 'Inter', arabic: 'IBM Plex Sans Arabic' },
  digits: 'latn',
  slipFooter: 'GoTandem Technologies · demo licence line printed on customer slips',
  smsSender: 'GOTANDEM',
};

/** A second, made-up bank used to show that nothing brand-specific is compiled in. */
export const EXAMPLE_BANK: Branding = {
  name: 'Example Bank Trade Desk',
  shortName: 'Example Bank',
  nameAr: 'مكتب التجارة - البنك المثال',
  shortNameAr: 'البنك المثال',
  tagline: 'Sample licensee theme',
  taglineAr: 'سمة بنك تجريبية',
  logo: null,
  logoOnDark: null,
  mark: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="3" y="3" width="42" height="42" rx="10" fill="#3B0D2B"/><path d="M14 34V14h20" fill="none" stroke="#D4A017" stroke-width="5" stroke-linecap="round"/><path d="M14 24h14" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>'),
  colors: { navy: '#3B0D2B', primary: '#8A1C4A', primarySoft: '#F6E6EE', accent: '#D4A017', ground: '#F7F4F6' },
  fonts: { latin: 'system-ui', arabic: 'IBM Plex Sans Arabic' },
  digits: 'latn',
  slipFooter: 'Example Bank S.A.E. · licence line',
  smsSender: 'EXAMPLEBNK',
};

/**
 * Loads the bank's theme from /api/branding at start-up and writes it into CSS variables on <html>.
 * Nothing brand-specific is compiled into the app; GOTANDEM is only the fallback when the server cannot be reached.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private doc = inject(DOCUMENT);
  private locale = inject(LocaleService);

  readonly brand = signal<Branding>(GOTANDEM);
  /** Where the current theme came from. */
  readonly source = signal<'bundled' | 'server' | 'preview'>('bundled');
  readonly problems = computed(() => colourProblems(this.brand().colors));

  readonly displayName = computed(() => {
    const b = this.brand();
    return (this.locale.lang() === 'ar' && b.nameAr) || b.name;
  });
  readonly displayShortName = computed(() => {
    const b = this.brand();
    return (this.locale.lang() === 'ar' && b.shortNameAr) || b.shortName || '';
  });
  readonly displayTagline = computed(() => {
    const b = this.brand();
    return (this.locale.lang() === 'ar' && b.taglineAr) || b.tagline || '';
  });

  private serverBrand: Branding | null = null;

  /** Fetches the theme; never throws, never waits more than 4 seconds. */
  async load(url = '/api/branding'): Promise<void> {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const b = (await res.json()) as Branding;
      this.serverBrand = b;
      this.apply(b, 'server');
    } catch (e) {
      console.warn('Theme could not be loaded; using the bundled GoTandem theme.', e);
      this.apply(GOTANDEM, 'bundled');
    }
  }

  /** Shows a theme without saving it anywhere (showcase and theme preview). */
  preview(b: Branding): void { this.apply(b, 'preview'); }

  /** Back to the theme the server gave. */
  reset(): void { this.apply(this.serverBrand ?? GOTANDEM, this.serverBrand ? 'server' : 'bundled'); }

  apply(b: Branding, source: 'bundled' | 'server' | 'preview' = 'preview'): void {
    const colours = { ...b.colors, primarySoft: b.colors.primarySoft || tint(b.colors.primary) };
    const theme: Branding = { ...b, colors: colours };
    const css = this.doc.documentElement.style;
    css.setProperty('--brand-navy', colours.navy);
    css.setProperty('--brand-primary', colours.primary);
    css.setProperty('--brand-primary-soft', colours.primarySoft);
    css.setProperty('--brand-accent', colours.accent);
    css.setProperty('--brand-ground', colours.ground);
    css.setProperty('--brand-font-latin', quoteFont(theme.fonts?.latin) ?? '"Inter"');
    css.setProperty('--brand-font-arabic', quoteFont(theme.fonts?.arabic) ?? '"IBM Plex Sans Arabic"');
    this.setStylesheet(theme.fonts?.stylesheet ?? null);
    this.setIcon(theme.mark ?? null);
    this.setMeta(colours.navy);
    this.brand.set(theme);
    this.source.set(source);
  }

  private setStylesheet(href: string | null): void {
    let link = this.doc.getElementById('tp-brand-fonts') as HTMLLinkElement | null;
    if (!href) { link?.remove(); return; }
    if (!link) {
      link = this.doc.createElement('link');
      link.id = 'tp-brand-fonts';
      link.rel = 'stylesheet';
      this.doc.head.appendChild(link);
    }
    link.href = href;
  }

  private setIcon(href: string | null): void {
    if (!href) return;
    let link = this.doc.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'icon';
      this.doc.head.appendChild(link);
    }
    link.type = href.includes('svg') ? 'image/svg+xml' : '';
    link.href = href;
  }

  private setMeta(colour: string): void {
    let meta = this.doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = this.doc.createElement('meta');
      meta.name = 'theme-color';
      this.doc.head.appendChild(meta);
    }
    meta.content = colour;
  }
}

function quoteFont(name: string | null | undefined): string | null {
  if (!name) return null;
  const generic = ['system-ui', 'sans-serif', 'serif', 'monospace'];
  return generic.includes(name) ? name : `"${name.replace(/"/g, '')}"`;
}
