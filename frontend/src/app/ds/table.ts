import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChildren, Directive, inject, input, output, signal, TemplateRef } from '@angular/core';
import { LocaleService } from './locale.service';
import { GtEmptyState } from './states';

export interface Column<T> {
  key: string;
  label: string;
  /** 'end' for amounts and numbers (tabular figures). */
  align?: 'start' | 'end';
  sortable?: boolean;
  /** Text for the cell when no gtCell template is given; defaults to row[key]. */
  text?: (row: T) => string;
  /** Value used to sort; defaults to row[key]. */
  sortValue?: (row: T) => string | number | null;
}

/** Custom cell: <ng-template gtCell="status" let-row><gt-chip ...></gt-chip></ng-template> */
@Directive({ selector: 'ng-template[gtCell]' })
export class GtCellDef {
  readonly gtCell = input.required<string>();
  readonly template = inject(TemplateRef);
}

/**
 * Data table: sortable headers, clickable rows (keyboard too), empty state, and a stacked layout on phones.
 */
@Component({
  selector: 'gt-table',
  imports: [NgTemplateOutlet, GtEmptyState],
  template: `
    <div class="gt-table-wrap">
      <table class="gt-table gt-table--stack">
        @if (caption()) { <caption>{{ caption() }}</caption> }
        <thead>
          <tr>
            @for (c of columns(); track c.key) {
              <th scope="col" [class.gt-num]="c.align === 'end'" [attr.aria-sort]="sortKey() === c.key ? (sortDir() === 1 ? 'ascending' : 'descending') : null">
                @if (c.sortable) {
                  <button type="button" (click)="sort(c.key)">{{ c.label }}<span aria-hidden="true">{{ sortKey() === c.key ? (sortDir() === 1 ? '▲' : '▼') : '↕' }}</span></button>
                } @else { {{ c.label }} }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of sorted(); track trackBy()(r, $index); let i = $index) {
            <tr [attr.data-clickable]="clickable() || null" [attr.data-selected]="selected() === r || null"
                [attr.tabindex]="clickable() ? 0 : null" (click)="clickable() && rowClick.emit(r)"
                (keydown.enter)="clickable() && rowClick.emit(r)">
              @for (c of columns(); track c.key) {
                <td [class.gt-num]="c.align === 'end'" [attr.data-label]="c.label">
                  @if (cells()[c.key]; as tpl) { <ng-container [ngTemplateOutlet]="tpl" [ngTemplateOutletContext]="{ $implicit: r, index: i }" /> }
                  @else { {{ cellText(c, r) }} }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (loading()) { <p class="gt-state" aria-live="polite">{{ i18n.t('loading') }}</p> }
    @else if (rows().length === 0) { <gt-empty-state [title]="emptyTitle()" [text]="emptyText()" icon="☰" /> }`,
})
export class GtTable<T> {
  protected i18n = inject(LocaleService);
  readonly columns = input.required<Column<T>[]>();
  readonly rows = input<T[]>([]);
  readonly caption = input<string | null>(null);
  readonly loading = input(false, { transform: booleanAttribute });
  readonly clickable = input(false, { transform: booleanAttribute });
  readonly selected = input<T | null>(null);
  readonly emptyTitle = input('Nothing here yet');
  readonly emptyText = input<string | null>(null);
  readonly trackBy = input<(row: T, index: number) => unknown>((_r, i) => i);
  readonly rowClick = output<T>();

  private defs = contentChildren(GtCellDef);
  protected cells = computed(() => Object.fromEntries(this.defs().map((d) => [d.gtCell(), d.template])) as Record<string, TemplateRef<unknown>>);
  protected sortKey = signal<string | null>(null);
  protected sortDir = signal<1 | -1>(1);

  protected sorted = computed(() => {
    const key = this.sortKey();
    const rows = this.rows();
    if (!key) return rows;
    const col = this.columns().find((c) => c.key === key);
    const val = (r: T) => (col?.sortValue ? col.sortValue(r) : ((r as Record<string, unknown>)[key] as string | number | null));
    const dir = this.sortDir();
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
    });
  });

  protected sort(key: string): void {
    if (this.sortKey() === key) this.sortDir.update((d) => (d === 1 ? -1 : 1));
    else { this.sortKey.set(key); this.sortDir.set(1); }
  }

  protected cellText(c: Column<T>, r: T): string {
    if (c.text) return c.text(r);
    const v = (r as Record<string, unknown>)[c.key];
    return v === null || v === undefined ? '' : String(v);
  }
}
