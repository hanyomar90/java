import { Component, computed, inject, input } from '@angular/core';
import { ThemeService } from './theme.service';

/**
 * The bank's lockup from the theme: its logo image if it supplied one, otherwise its mark plus its name.
 * Use variant="dark" on the navy side bar.
 */
@Component({
  selector: 'gt-brand-lockup',
  host: { '[class]': '"gt-lockup" + (variant() === "dark" ? " gt-lockup--dark" : "")' },
  template: `
    @if (logo(); as src) {
      <img class="gt-lockup__logo" [src]="src" [alt]="theme.displayName()" />
    } @else {
      @if (theme.brand().mark; as m) { <img class="gt-lockup__mark" [src]="m" alt="" /> }
      <span class="gt-lockup__text">
        <span class="gt-lockup__name">@if (short()) {<span>{{ short() }}</span> }{{ rest() }}</span>
        @if (tagline() && theme.displayTagline()) { <span class="gt-lockup__tag">{{ theme.displayTagline() }}</span> }
      </span>
    }`,
})
export class GtBrandLockup {
  protected theme = inject(ThemeService);
  readonly variant = input<'light' | 'dark'>('light');
  readonly tagline = input(true);

  protected logo = computed(() => {
    const b = this.theme.brand();
    return this.variant() === 'dark' ? b.logoOnDark : b.logo;
  });
  /** The short name is highlighted inside the full name when it starts with it: "GoTandem" + " Trade Portal". */
  protected short = computed(() => {
    const n = this.theme.displayName(), s = this.theme.displayShortName();
    return s && n.startsWith(s) ? s : '';
  });
  protected rest = computed(() => this.theme.displayName().slice(this.short().length));
}
