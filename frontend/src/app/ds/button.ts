import { booleanAttribute, Component, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';

/**
 * Button. Use on <button> or <a>: <button gtButton="primary">Book at 48.6898</button>.
 * Labels say the outcome ("Approve and release"), never "Submit" or "OK". While loading the button keeps its width,
 * shows a spinner and is announced as busy.
 */
@Component({
  selector: 'button[gtButton], a[gtButton]',
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() ? "true" : null',
    '[attr.aria-disabled]': 'loading() ? "true" : null',
  },
  template: `@if (loading()) {<span class="gt-spinner" aria-hidden="true"></span>}<ng-content />`,
})
export class GtButton {
  readonly gtButton = input<ButtonVariant | ''>('secondary');
  readonly size = input<'md' | 'sm'>('md');
  readonly block = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });

  protected classes = computed(() => {
    const v = this.gtButton() || 'secondary';
    return ['gt-btn', `gt-btn--${v}`, this.size() === 'sm' ? 'gt-btn--sm' : '', this.block() ? 'gt-btn--block' : ''].filter(Boolean).join(' ');
  });
}
