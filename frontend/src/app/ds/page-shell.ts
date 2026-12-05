import { Component, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { GtLangSwitch } from './lang-switch';
import { LocaleService } from './locale.service';
import { GtBrandLockup } from './lockup';

export interface ShellNavItem { path: string; label: string; icon?: string; exact?: boolean; }

/**
 * App frame with the bank's branding: navy side bar with the lockup and navigation, a top bar
 * ([shellTop] for the page title, [shellUser] for the signed-in user), a skip link, and a slide-in menu on phones.
 */
@Component({
  selector: 'gt-page-shell',
  imports: [RouterLink, RouterLinkActive, GtBrandLockup, GtLangSwitch],
  template: `
    <a class="gt-shell__skip" href="#gt-main" (click)="focusMain($event)">{{ i18n.t('skip') }}</a>
    <div class="gt-shell" [attr.data-open]="menuOpen()">
      <aside class="gt-shell__side" [attr.aria-label]="navLabel()">
        <gt-brand-lockup variant="dark" />
        <nav class="gt-shell__nav" [attr.aria-label]="navLabel()">
          @for (n of nav(); track n.path) {
            <a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!n.exact }" ariaCurrentWhenActive="page" (click)="menuOpen.set(false)">
              <span class="gt-shell__ico" aria-hidden="true">{{ n.icon }}</span>{{ n.label }}
            </a>
          }
        </nav>
        <div class="gt-shell__foot">
          <gt-lang-switch [dark]="true" />
          @if (footNote()) { <span>{{ footNote() }}</span> }
        </div>
      </aside>
      <div class="gt-shell__main">
        <header class="gt-shell__top">
          <button type="button" class="gt-icon-btn gt-shell__menu" [attr.aria-label]="i18n.t('menu')" [attr.aria-expanded]="menuOpen()" (click)="menuOpen.set(!menuOpen())">☰</button>
          <ng-content select="[shellTop]" />
          <div class="gt-shell__top-end"><ng-content select="[shellUser]" /></div>
        </header>
        <main class="gt-shell__content" id="gt-main" tabindex="-1"><ng-content /></main>
      </div>
    </div>`,
})
export class GtPageShell {
  protected i18n = inject(LocaleService);
  readonly nav = input<ShellNavItem[]>([]);
  readonly navLabel = input('Main');
  readonly footNote = input<string | null>(null);
  protected menuOpen = signal(false);

  protected focusMain(e: Event): void {
    e.preventDefault();
    document.getElementById('gt-main')?.focus();
  }
}
