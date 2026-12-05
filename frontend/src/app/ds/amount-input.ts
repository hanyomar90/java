import { Component, computed, forwardRef, inject, input, model, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { GtField } from './field';
import { formatNumber, minorUnits, parseAmount } from './format';

/**
 * Amount with its currency code in front. Digits stay left-to-right in Arabic screens; Arabic-Indic digits
 * and "250k" / "1.5m" shortcuts are accepted. The form value is a number (or null), rounded to the currency's decimals.
 * Shows "250,000.00" when not focused.
 */
@Component({
  selector: 'gt-amount-input',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GtAmountInput), multi: true }],
  template: `
    <div class="gt-amount" dir="ltr" [attr.data-invalid]="field?.invalid() ? 'true' : null">
      <span class="gt-amount__ccy">
        @if (currencies().length > 1) {
          <select [attr.aria-label]="currencyLabel()" [value]="currency()" (change)="setCurrency($any($event.target).value)" [disabled]="disabled()">
            @for (c of currencies(); track c) { <option [value]="c" [selected]="c === currency()">{{ c }}</option> }
          </select>
        } @else { {{ currency() }} }
      </span>
      <input [id]="field?.controlId" type="text" inputmode="decimal" autocomplete="off" spellcheck="false"
        [attr.aria-describedby]="field?.describedBy() ?? null" [attr.aria-invalid]="field?.invalid() ? 'true' : null"
        [attr.aria-required]="field?.required() ? 'true' : null" [placeholder]="placeholder()"
        [value]="text()" [disabled]="disabled()"
        (input)="typed($any($event.target).value)" (focus)="focused.set(true)" (blur)="blurred()" />
    </div>`,
})
export class GtAmountInput implements ControlValueAccessor {
  protected field = inject(GtField, { optional: true });
  /** The currency; two-way bindable when a list of currencies is given. */
  readonly currency = model('USD');
  readonly currencies = input<string[]>([]);
  readonly currencyLabel = input('Currency');

  protected value = signal<number | null>(null);
  protected raw = signal<string>('');
  protected focused = signal(false);
  protected disabled = signal(false);
  protected placeholder = computed(() => formatNumber(0, minorUnits(this.currency())));
  protected text = computed(() => {
    if (this.focused()) return this.raw();
    const v = this.value();
    return v === null ? this.raw() : formatNumber(v, minorUnits(this.currency()));
  });

  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  protected typed(text: string): void {
    this.raw.set(text);
    const v = parseAmount(text, this.currency());
    this.value.set(v);
    this.onChange(v);
  }

  protected blurred(): void {
    this.focused.set(false);
    const v = this.value();
    if (v !== null) this.raw.set(String(v));
    this.onTouched();
  }

  protected setCurrency(c: string): void {
    this.currency.set(c);
    const v = parseAmount(this.raw(), c);
    this.value.set(v);
    this.onChange(v);
  }

  writeValue(v: number | null): void {
    this.value.set(v ?? null);
    this.raw.set(v === null || v === undefined ? '' : String(v));
  }
  registerOnChange(fn: (v: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled.set(d); }
}
