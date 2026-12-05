import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { LocaleService } from './locale.service';

/** Renders the toasts raised with ToastService. Put once in the root component. Failures are announced assertively. */
@Component({
  selector: 'gt-toast-host',
  template: `
    <div class="gt-toasts" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div [class]="'gt-toast gt-toast--' + t.tone" [attr.role]="t.tone === 'bad' ? 'alert' : 'status'">
          <span class="gt-toast__text">{{ t.text }}</span>
          <button type="button" class="gt-icon-btn" (click)="toast.dismiss(t.id)" [attr.aria-label]="i18n.t('dismiss')">✕</button>
        </div>
      }
    </div>`,
})
export class GtToastHost {
  protected toast = inject(ToastService);
  protected i18n = inject(LocaleService);
}
