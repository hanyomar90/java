import { Component, computed, inject, input } from '@angular/core';
import { LocaleService } from './locale.service';

export interface Step { key: string; label: string; labelAr?: string; }
export type StepState = 'done' | 'current' | 'stopped' | 'skipped' | 'todo';

/** The six stops of every FX ticket. */
export const FX_STOPS: Step[] = [
  { key: 'ask', label: 'Ask', labelAr: 'الطلب' },
  { key: 'check', label: 'Check', labelAr: 'التحقق' },
  { key: 'price', label: 'Price', labelAr: 'التسعير' },
  { key: 'offer', label: 'Offer', labelAr: 'العرض' },
  { key: 'book', label: 'Book', labelAr: 'الحجز' },
  { key: 'settle', label: 'Settle', labelAr: 'التسوية' },
];

export function stepStates(steps: Step[], current: string | null, opts: { stopped?: boolean; startAt?: string | null; complete?: boolean } = {}): StepState[] {
  const ci = current ? steps.findIndex((s) => s.key === current) : -1;
  const si = opts.startAt ? steps.findIndex((s) => s.key === opts.startAt) : 0;
  return steps.map((_, i) => {
    if (i < si) return 'skipped';
    if (opts.complete) return 'done';
    if (i < ci) return 'done';
    if (i === ci) return opts.stopped ? 'stopped' : 'current';
    return 'todo';
  });
}

/**
 * Progress stepper. Done in green, the current stop in the brand primary, a stopped ticket in red.
 * Tickets linked to an LC, IDC or transfer start at Price: the earlier stops show as not needed.
 */
@Component({
  selector: 'gt-stepper',
  template: `
    <ol class="gt-stepper" [attr.aria-label]="label()">
      @for (s of steps(); track s.key; let i = $index) {
        <li [attr.data-state]="states()[i]" [attr.aria-current]="states()[i] === 'current' || states()[i] === 'stopped' ? 'step' : null">
          <span class="gt-stepper__n"><span class="gt-stepper__dot" aria-hidden="true">{{ mark(states()[i], i) }}</span>{{ i18n.t('step') }} {{ i + 1 }}</span>
          <span class="gt-stepper__label">{{ name(s) }}</span>
          <span class="gt-sr-only">, {{ stateWord(states()[i]) }}</span>
        </li>
      }
    </ol>`,
})
export class GtStepper {
  protected i18n = inject(LocaleService);
  readonly steps = input<Step[]>(FX_STOPS);
  readonly current = input<string | null>(null);
  readonly stopped = input(false);
  readonly complete = input(false);
  readonly startAt = input<string | null>(null);
  readonly label = input('Progress');

  protected states = computed(() => stepStates(this.steps(), this.current(), { stopped: this.stopped(), startAt: this.startAt(), complete: this.complete() }));

  protected name(s: Step): string { return (this.i18n.lang() === 'ar' && s.labelAr) || s.label; }
  protected mark(st: StepState, i: number): string {
    return st === 'done' ? '✓' : st === 'stopped' ? '✕' : st === 'skipped' ? '–' : String(i + 1);
  }
  protected stateWord(st: StepState): string {
    return this.i18n.t(st === 'todo' ? 'notStarted' : st);
  }
}
