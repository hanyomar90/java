import { Component, computed, input } from '@angular/core';
import { formatRate } from './format';

/**
 * Exchange rate, always "1 foreign = n local" with 4 decimals and tabular figures.
 * Never "bid/ask" or "buy/sell" on branch screens. Reads left-to-right in Arabic too.
 */
@Component({
  selector: 'gt-rate',
  host: { '[class]': '"gt-rate" + (size() === "lg" ? " gt-rate--lg" : "")', role: 'text', '[attr.aria-label]': 'spoken()' },
  template: `<span aria-hidden="true">1</span><span class="gt-rate__ccy" aria-hidden="true">{{ foreign() }}</span><span aria-hidden="true">=</span><b aria-hidden="true">{{ text() }}</b><span class="gt-rate__ccy" aria-hidden="true">{{ local() }}</span>`,
})
export class GtRate {
  readonly rate = input.required<number>();
  readonly foreign = input.required<string>();
  readonly local = input.required<string>();
  readonly decimals = input(4);
  readonly size = input<'md' | 'lg'>('md');
  protected text = computed(() => formatRate(this.rate(), this.decimals()));
  protected spoken = computed(() => `1 ${this.foreign()} = ${this.text()} ${this.local()}`);
}
