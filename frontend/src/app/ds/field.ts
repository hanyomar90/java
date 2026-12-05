import { booleanAttribute, Component, computed, Directive, inject, input } from '@angular/core';

let seq = 0;

/**
 * Labelled form field: label, the control, a hint and an error, wired for screen readers.
 * <gt-field label="Amount" hint="Up to USD 50,000 gets a rate at once" [error]="amountError()"><input gtInput ... /></gt-field>
 * An error says what is wrong and what to do: "Enter an amount above USD 0.00".
 */
@Component({
  selector: 'gt-field',
  host: { class: 'gt-field' },
  template: `
    <label class="gt-field__label" [attr.for]="controlId">{{ label() }}@if (required()) {<span class="gt-field__req" aria-hidden="true">*</span>}</label>
    <ng-content />
    @if (hint() && !error()) { <span class="gt-field__hint" [id]="hintId">{{ hint() }}</span> }
    @if (error()) { <span class="gt-field__error" [id]="errorId" role="alert">{{ error() }}</span> }`,
})
export class GtField {
  readonly label = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly error = input<string | null | undefined>(null);
  readonly required = input(false, { transform: booleanAttribute });

  readonly controlId = `gt-f-${++seq}`;
  readonly hintId = `${this.controlId}-hint`;
  readonly errorId = `${this.controlId}-error`;
  readonly describedBy = computed(() => (this.error() ? this.errorId : this.hint() ? this.hintId : null));
  readonly invalid = computed(() => !!this.error());
}

/** Styles a native input, textarea or select and links it to the surrounding gt-field. */
@Directive({
  selector: 'input[gtInput], textarea[gtInput], select[gtInput]',
  host: {
    class: 'gt-input',
    '[id]': 'id()',
    '[attr.aria-describedby]': 'field?.describedBy() ?? null',
    '[attr.aria-invalid]': 'field?.invalid() ? "true" : null',
    '[attr.aria-required]': 'field?.required() ? "true" : null',
  },
})
export class GtInput {
  protected field = inject(GtField, { optional: true });
  readonly inputId = input<string | null>(null, { alias: 'id' });
  protected id = computed(() => this.inputId() ?? this.field?.controlId ?? null);
}
