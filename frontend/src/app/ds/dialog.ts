import { Component, effect, ElementRef, inject, input, model, output, viewChild } from '@angular/core';
import { LocaleService } from './locale.service';

/**
 * Modal dialog on the native <dialog>: focus is trapped and returned, Escape closes, the page behind is inert.
 * <gt-dialog [(open)]="confirming" title="Reject deal FX-1042?" tone="danger">
 *   <p>...</p>
 *   <ng-container dialogActions><button gtButton (click)="confirming.set(false)">Keep it</button>...</ng-container>
 * </gt-dialog>
 */
@Component({
  selector: 'gt-dialog',
  template: `
    <dialog #dlg class="gt-dialog" [attr.data-tone]="tone()" [attr.aria-labelledby]="id + '-t'" (close)="onClose()">
      <div class="gt-dialog__head">
        <h2 [id]="id + '-t'">{{ title() }}</h2>
        <button type="button" class="gt-icon-btn" [attr.aria-label]="i18n.t('close')" (click)="open.set(false)">✕</button>
      </div>
      <div class="gt-dialog__body"><ng-content /></div>
      <div class="gt-dialog__actions"><ng-content select="[dialogActions]" /></div>
    </dialog>`,
})
export class GtDialog {
  private static seq = 0;
  protected i18n = inject(LocaleService);
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly tone = input<'default' | 'danger'>('default');
  readonly closed = output<void>();
  protected readonly id = `gt-dlg-${++GtDialog.seq}`;
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const d = this.dlg().nativeElement;
      if (this.open() && !d.open) {
        if (typeof d.showModal === 'function') d.showModal();
        else d.setAttribute('open', '');
      } else if (!this.open() && d.open) {
        if (typeof d.close === 'function') d.close();
        else d.removeAttribute('open');
      }
    });
  }

  protected onClose(): void {
    if (this.open()) this.open.set(false);
    this.closed.emit();
  }
}
