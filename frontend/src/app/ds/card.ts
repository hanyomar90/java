import { booleanAttribute, Component, input } from '@angular/core';

/** Card: optional title, subtitle and actions ([cardActions]); the body is projected. */
@Component({
  selector: 'gt-card',
  host: { class: 'gt-card', '[attr.data-highlight]': 'highlight() || null', '[attr.data-accent]': 'accent() || null' },
  template: `
    @if (title()) {
      <div class="gt-card__head">
        <div><h2 class="gt-card__title">{{ title() }}</h2>@if (subtitle()) {<p class="gt-card__sub">{{ subtitle() }}</p>}</div>
        <div class="gt-card__actions"><ng-content select="[cardActions]" /></div>
      </div>
    }
    <div class="gt-card__body"><ng-content /></div>`,
})
export class GtCard {
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);
  /** Brand-coloured outline for the card that needs the user's action. */
  readonly highlight = input(false, { transform: booleanAttribute });
  /** Gold top edge for customer-facing figures. */
  readonly accent = input(false, { transform: booleanAttribute });
}

/** Inline message: what happened and what to do next. */
@Component({
  selector: 'gt-note',
  host: { '[class]': '"gt-note" + (tone() === "info" ? "" : " gt-note--" + tone())', '[attr.role]': 'tone() === "bad" ? "alert" : "status"' },
  template: `<div>@if (title()) {<b class="gt-note__title">{{ title() }}</b>}<ng-content /></div>`,
})
export class GtNote {
  readonly tone = input<'info' | 'good' | 'warn' | 'bad'>('info');
  readonly title = input<string | null>(null);
}
