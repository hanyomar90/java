import { Component, inject, input } from '@angular/core';
import { LocaleService } from './locale.service';

/** English / Arabic switch. Arabic mirrors the whole layout (dir="rtl"). */
@Component({
  selector: 'gt-lang-switch',
  template: `
    <div [class]="'gt-seg' + (dark() ? ' gt-seg--dark' : '')" role="group" [attr.aria-label]="locale.t('language')">
      <button type="button" lang="en" [attr.aria-pressed]="locale.lang() === 'en'" (click)="locale.set('en')">English</button>
      <button type="button" lang="ar" [attr.aria-pressed]="locale.lang() === 'ar'" (click)="locale.set('ar')">عربي</button>
    </div>`,
})
export class GtLangSwitch {
  protected locale = inject(LocaleService);
  readonly dark = input(false);
}
