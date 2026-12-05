import { Injectable, signal } from '@angular/core';

export interface Toast { id: number; text: string; tone: 'good' | 'warn' | 'bad' | 'info'; }

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  show(text: string, tone: Toast['tone'] = 'good'): void {
    const t = { id: ++this.seq, text, tone };
    this.toasts.update((l) => [...l, t]);
    setTimeout(() => this.dismiss(t.id), tone === 'bad' ? 8000 : 4500);
  }

  dismiss(id: number): void {
    this.toasts.update((l) => l.filter((t) => t.id !== id));
  }
}
