import { Component, computed, input } from '@angular/core';
import { STATUS_LABEL, statusTone } from '../core/labels';

@Component({
  selector: 'tp-status',
  template: `<span class="chip" [class]="'chip ' + tone()">{{ label() }}</span>`,
})
export class StatusChip {
  readonly status = input.required<string>();
  protected label = computed(() => STATUS_LABEL[this.status()] ?? this.status());
  protected tone = computed(() => statusTone(this.status()));
}

@Component({
  selector: 'tp-route',
  template: `
    @if (route() && route() !== 'NONE') {
      <span class="rail" [class.papss]="route() === 'PAPSS'" [class.swift]="route() === 'SWIFT'">
        {{ route() }}@if (msg()) {<small>{{ msg() }}</small>}
      </span>
    } @else {
      <span class="rail none">No rail</span>
    }`,
})
export class RouteBadge {
  readonly route = input<string | null>();
  readonly msg = input<string | null>();
}
