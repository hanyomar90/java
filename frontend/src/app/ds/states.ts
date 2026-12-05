import { Component, inject, input, output } from '@angular/core';
import { LocaleService } from './locale.service';

/** Empty state: say why it is empty and, when there is one, the next step (projected button). */
@Component({
  selector: 'gt-empty-state',
  host: { class: 'gt-state', role: 'status' },
  template: `
    <span class="gt-state__icon" aria-hidden="true">{{ icon() }}</span>
    <h3>{{ title() }}</h3>
    @if (text()) { <p>{{ text() }}</p> }
    <div class="gt-state__actions"><ng-content /></div>`,
})
export class GtEmptyState {
  readonly title = input.required<string>();
  readonly text = input<string | null>(null);
  readonly icon = input('✓');
}

/** Error state: what failed, what to do, a reference support can trace, and a retry. */
@Component({
  selector: 'gt-error-state',
  host: { class: 'gt-state gt-state--error', role: 'alert' },
  template: `
    <span class="gt-state__icon" aria-hidden="true">!</span>
    <h3>{{ title() }}</h3>
    @if (message()) { <p>{{ message() }}</p> }
    @if (reference()) { <span class="gt-state__ref">{{ i18n.t('reference') }}: <bdi>{{ reference() }}</bdi></span> }
    <div class="gt-state__actions">
      @if (retryable()) { <button type="button" class="gt-btn gt-btn--primary" (click)="retry.emit()">{{ retryLabel() || i18n.t('tryAgain') }}</button> }
      <ng-content />
    </div>`,
})
export class GtErrorState {
  protected i18n = inject(LocaleService);
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
  readonly reference = input<string | null>(null);
  readonly retryable = input(true);
  readonly retryLabel = input<string | null>(null);
  readonly retry = output<void>();
}
