import { Component, computed, inject, input, output, signal } from '@angular/core';
import { LocaleService } from './locale.service';

export interface CheckItem {
  text: string;
  detail?: string;
  /** system: the system proved it (cannot be unticked). attention: a person must read it (never hidden). */
  kind: 'system' | 'attention';
}

/**
 * Checker checklist. Ticked lines are what the system proved; amber "!" lines need the checker's eyes
 * and each has an "I have read this" box. (allRead) tells the screen when approval can be offered.
 */
@Component({
  selector: 'gt-checklist',
  template: `
    <ul class="gt-checklist">
      @for (it of items(); track $index; let i = $index) {
        <li [attr.data-kind]="it.kind">
          <span class="gt-checklist__mark" aria-hidden="true">{{ it.kind === 'system' ? '✓' : '!' }}</span>
          <div>
            <span class="gt-sr-only">{{ it.kind === 'system' ? i18n.t('systemChecked') : i18n.t('needsEyes') }}: </span>{{ it.text }}
            @if (it.detail) { <span class="gt-checklist__detail">{{ it.detail }}</span> }
            @if (it.kind === 'attention') {
              <label><input type="checkbox" [checked]="read().has(i)" (change)="toggle(i, $any($event.target).checked)" />{{ i18n.t('readIt') }}</label>
            }
          </div>
        </li>
      }
    </ul>`,
})
export class GtChecklist {
  protected i18n = inject(LocaleService);
  readonly items = input<CheckItem[]>([]);
  readonly allRead = output<boolean>();
  protected read = signal<Set<number>>(new Set());
  private attention = computed(() => this.items().map((it, i) => (it.kind === 'attention' ? i : -1)).filter((i) => i >= 0));

  protected toggle(i: number, on: boolean): void {
    const next = new Set(this.read());
    if (on) next.add(i); else next.delete(i);
    this.read.set(next);
    this.allRead.emit(this.attention().every((a) => next.has(a)));
  }
}
