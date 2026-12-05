import { Component, computed, inject, input, output, signal } from '@angular/core';
import { GtChip, Tone } from './chip';
import { GtCountdown } from './countdown';
import { formatAmount } from './format';
import { LocaleService } from './locale.service';
import { GtRate } from './rate';
import { ThemeService } from './theme.service';

export interface Leg { ccy: string; amount: number; }

/**
 * The FX ticket: the same component at every role. Navy header with a gold edge (customer, reference, status),
 * then "Customer pays" -> "Customer gets" in the customer's words (pay leg first: left in English, right in Arabic),
 * the rate, the validity clock, and the role's actions.
 * At 0:00 the actions are removed, not disabled, and the [ticketExpired] slot (e.g. "Ask for a new rate") is shown.
 */
@Component({
  selector: 'gt-fx-ticket',
  imports: [GtChip, GtCountdown, GtRate],
  host: { class: 'gt-ticket' },
  template: `
    <div class="gt-ticket__head">
      <div><small>{{ reference() }}</small><b>{{ customer() }}</b></div>
      <gt-chip [tone]="isExpired() ? 'bad' : statusTone()">{{ isExpired() ? i18n.t('expired') : status() }}</gt-chip>
    </div>
    <div class="gt-ticket__body">
      <div class="gt-ticket__legs">
        <div class="gt-ticket__leg" data-leg="pays"><small>{{ i18n.t('customerPays') }}</small><b>{{ money(pays()) }}</b></div>
        <span class="gt-ticket__arrow" aria-hidden="true">→</span>
        <div class="gt-ticket__leg" data-leg="gets"><small>{{ i18n.t('customerGets') }}</small><b>{{ money(gets()) }}</b></div>
      </div>
      @if (rate(); as r) {
        <div class="gt-ticket__rate">
          <div><small class="gt-field__hint">{{ i18n.t('rate') }}</small><br /><gt-rate [rate]="r" [foreign]="foreign()" [local]="local()" size="lg" /></div>
        </div>
      }
      @if (validUntil(); as v) { <gt-countdown [validUntil]="v" [total]="total()" (expired)="onExpired()" /> }
      @if (isExpired()) {
        <div class="gt-ticket__expired">
          <div class="gt-note gt-note--bad" role="alert"><div><b class="gt-note__title">{{ i18n.t('rateExpired') }}</b>{{ i18n.t('rateExpiredHelp') }}</div></div>
          <div class="gt-ticket__actions"><ng-content select="[ticketExpired]" /></div>
        </div>
      } @else {
        <div class="gt-ticket__actions"><ng-content select="[ticketActions]" /></div>
      }
    </div>`,
})
export class GtFxTicket {
  protected i18n = inject(LocaleService);
  private theme = inject(ThemeService);
  readonly reference = input.required<string>();
  readonly customer = input.required<string>();
  readonly status = input.required<string>();
  readonly statusTone = input<Tone>('brand');
  readonly pays = input.required<Leg>();
  readonly gets = input.required<Leg>();
  readonly rate = input<number | null>(null);
  /** The foreign and local currencies of the rate; default from the legs (the non-local leg is foreign). */
  readonly localCcy = input('EGP');
  readonly validUntil = input<number | string | Date | null>(null);
  readonly total = input(600);
  readonly expired = output<void>();

  protected foreign = computed(() => (this.pays().ccy === this.localCcy() ? this.gets().ccy : this.pays().ccy));
  protected local = computed(() => this.localCcy());
  private expiredFlag = signal(false);
  readonly isExpired = computed(() => !!this.validUntil() && this.expiredFlag());

  protected money(l: Leg): string { return formatAmount(l.amount, l.ccy, this.theme.brand().digits ?? 'latn'); }

  protected onExpired(): void {
    this.expiredFlag.set(true);
    this.expired.emit();
  }
}
