import { booleanAttribute, Component, forwardRef, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { GtField } from './field';

export interface SelectOption { value: string; label: string; disabled?: boolean; }

/** Select built on the native <select>, so it works with keyboards, screen readers and phones. */
@Component({
  selector: 'gt-select',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GtSelect), multi: true }],
  template: `
    <select class="gt-input" [id]="field?.controlId" [disabled]="disabled()" [value]="value() ?? ''"
      [attr.aria-describedby]="field?.describedBy() ?? null" [attr.aria-invalid]="field?.invalid() ? 'true' : null"
      [attr.aria-required]="field?.required() ? 'true' : null"
      (change)="pick($any($event.target).value)" (blur)="touched()">
      @if (placeholder()) { <option value="" [disabled]="required()">{{ placeholder() }}</option> }
      @for (o of options(); track o.value) { <option [value]="o.value" [disabled]="!!o.disabled" [selected]="o.value === value()">{{ o.label }}</option> }
    </select>`,
})
export class GtSelect implements ControlValueAccessor {
  protected field = inject(GtField, { optional: true });
  readonly options = input<SelectOption[]>([]);
  readonly placeholder = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  protected value = signal<string | null>(null);
  protected disabled = signal(false);
  private onChange: (v: string | null) => void = () => {};
  protected touched: () => void = () => {};

  protected pick(v: string): void {
    this.value.set(v || null);
    this.onChange(v || null);
  }
  writeValue(v: string | null): void { this.value.set(v); }
  registerOnChange(fn: (v: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(d: boolean): void { this.disabled.set(d); }
}
