import { Component, input } from '@angular/core';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'muted' | 'brand' | 'accent';

/**
 * Status chip. Always carries words; colour is never the only signal.
 * good = done, warn = needs attention or waiting, bad = stopped or refused, info/brand = in progress, muted = draft or closed.
 * Status colours are fixed in every theme; only brand and accent follow the bank's colours.
 */
@Component({
  selector: 'gt-chip',
  host: { '[class]': '"gt-chip gt-chip--" + tone()' },
  template: `<ng-content />`,
})
export class GtChip {
  readonly tone = input<Tone>('info');
}
