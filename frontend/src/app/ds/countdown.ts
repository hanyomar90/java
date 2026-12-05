import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ServerClock } from './clock.service';
import { formatClock, formatTimeOfDay, toMillis } from './format';
import { LocaleService } from './locale.service';

export type ClockTone = 'good' | 'warn' | 'bad' | 'expired';

/** Rate validity tone: green above 2:00, amber from 2:00, red from 0:30, expired at 0:00. */
export function countdownTone(secondsLeft: number): ClockTone {
  if (secondsLeft <= 0) return 'expired';
  if (secondsLeft <= 30) return 'bad';
  if (secondsLeft <= 120) return 'warn';
  return 'good';
}

/** Screen readers hear the clock only at these moments, not every second. */
export const ANNOUNCE_AT = [120, 60, 30, 0];

/**
 * Rate validity clock: m:ss, "valid until hh:mm" and a draining bar. Runs on server time.
 * Emits (expired) once at 0:00; the screen then removes (not disables) the actions that use the rate.
 */
@Component({
  selector: 'gt-countdown',
  host: { class: 'gt-clock', '[attr.data-tone]': 'tone()' },
  template: `
    <span class="gt-clock__time" aria-hidden="true">{{ left() > 0 ? clock() : '0:00' }}</span>
    <span class="gt-clock__meta">
      @if (left() > 0) { {{ i18n.t('left') }} · {{ i18n.t('validUntil') }} <bdi>{{ until() }}</bdi> } @else { {{ i18n.t('expired') }} }
    </span>
    <span class="gt-clock__bar" aria-hidden="true"><i [style.inline-size.%]="percent()"></i></span>
    <span class="gt-sr-only" aria-live="polite">{{ announcement() }}</span>`,
})
export class GtCountdown {
  protected i18n = inject(LocaleService);
  private clockSvc = inject(ServerClock);

  /** When the rate stops being valid: epoch ms, ISO text or Date (server time). */
  readonly validUntil = input.required<number | string | Date>();
  /** The full validity in seconds (e.g. 120 for a board rate, 600 for a dealer rate); sizes the bar. */
  readonly total = input(600);
  readonly expired = output<void>();

  private until$ = computed(() => toMillis(this.validUntil()) ?? 0);
  readonly left = computed(() => Math.max(0, Math.ceil((this.until$() - this.clockSvc.now()) / 1000)));
  readonly tone = computed(() => countdownTone(this.left()));
  protected clock = computed(() => formatClock(this.left()));
  protected until = computed(() => formatTimeOfDay(this.until$() - this.clockSvc.offset()));
  protected percent = computed(() => Math.max(0, Math.min(100, (this.left() / Math.max(1, this.total())) * 100)));
  protected announcement = signal('');

  private prev: number | null = null;
  private fired = false;

  constructor() {
    effect(() => {
      const left = this.left();
      untracked(() => {
        const prev = this.prev;
        if (prev !== null) {
          const crossed = ANNOUNCE_AT.find((m) => prev > m && left <= m);
          if (crossed !== undefined)
            this.announcement.set(crossed === 0 ? this.i18n.t('clockGone') : this.i18n.t('clockAnnounce', { t: formatClock(crossed) }));
        }
        this.prev = left;
        if (left === 0 && !this.fired) { this.fired = true; this.expired.emit(); }
        if (left > 0) this.fired = false;
      });
    });
  }
}

/** Queue row clock: how long an item has waited. Green under 4:00, amber to 6:00, red after. */
export function waitingTone(seconds: number): 'good' | 'warn' | 'bad' {
  if (seconds < 240) return 'good';
  if (seconds <= 360) return 'warn';
  return 'bad';
}

@Component({
  selector: 'gt-waiting-clock',
  host: { class: 'gt-wait', '[attr.data-tone]': 'tone()', role: 'text', '[attr.aria-label]': 'label()' },
  template: `<span aria-hidden="true">◷</span><span dir="ltr">{{ text() }}</span>`,
})
export class GtWaitingClock {
  private clockSvc = inject(ServerClock);
  private i18n = inject(LocaleService);
  readonly since = input.required<number | string | Date>();
  private seconds = computed(() => Math.max(0, Math.floor((this.clockSvc.now() - (toMillis(this.since()) ?? 0)) / 1000)));
  protected tone = computed(() => waitingTone(this.seconds()));
  protected text = computed(() => formatClock(this.seconds()));
  protected label = computed(() => `${this.text()} ${this.i18n.t('waiting')}`);
}
