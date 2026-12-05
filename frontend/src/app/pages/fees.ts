import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { errorText } from '../core/http';
import { PRODUCT_LABEL } from '../core/labels';
import { FeeRow } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusChip } from '../shared/ui';

interface Draft { replacesId: number | null; product: string; route: string; feeCurrency: string; fixedAmount: number; percentage: number; minAmount: number; maxAmount: number; changeReason: string; }

@Component({
  selector: 'tp-fees',
  imports: [FormsModule, DecimalPipe, DatePipe, PercentPipe, StatusChip],
  template: `
    <div class="page-head"><div><h1>Fee schedule</h1><p class="sub">Fees by product and rail. Every change needs a fees maker to propose it and a different fees checker to approve it.</p></div>
      @if (auth.has('FEES_MAKER')) { <button class="btn primary" (click)="startNew()">＋ Propose new fee</button> }</div>

    @if (draft) {
      <section class="card highlight">
        <h2>{{ draft.replacesId ? 'Propose a change' : 'Propose a new fee' }}</h2>
        <form class="form-grid" (ngSubmit)="propose()">
          <label class="field"><span>Product</span><select name="p" [(ngModel)]="draft.product" [disabled]="!!draft.replacesId">
            @for (p of products; track p) { <option [value]="p">{{ productLabel[p] }}</option> }</select></label>
          <label class="field"><span>Rail</span><select name="r" [(ngModel)]="draft.route" [disabled]="!!draft.replacesId"><option value="PAPSS">PAPSS</option><option value="SWIFT">SWIFT</option><option value="NONE">No rail</option></select></label>
          <label class="field"><span>Fee currency</span><input name="c" [(ngModel)]="draft.feeCurrency" maxlength="3" /></label>
          <label class="field"><span>Percentage of amount</span><input name="pc" type="number" step="0.0001" [(ngModel)]="pct" /><small>In percent, e.g. 0.1 for 0.1%</small></label>
          <label class="field"><span>Minimum</span><input name="mi" type="number" [(ngModel)]="draft.minAmount" /></label>
          <label class="field"><span>Maximum</span><input name="ma" type="number" [(ngModel)]="draft.maxAmount" /><small>0 means no cap</small></label>
          <label class="field"><span>Fixed amount</span><input name="f" type="number" [(ngModel)]="draft.fixedAmount" /></label>
          <label class="field wide"><span>Reason for the change <i>*</i></span><input name="why" [(ngModel)]="draft.changeReason" placeholder="For example: Finance circular 2026/14" /></label>
          @if (error()) { <p class="note bad wide">{{ error() }}</p> }
          <div class="btn-row wide"><button class="btn primary" [disabled]="busy()">Send for approval</button><button type="button" class="btn ghost" (click)="draft = null">Cancel</button></div>
        </form>
      </section>
    }

    <section class="card">
      <div class="card-head"><h2>Waiting for approval</h2><span class="count">{{ pending().length }}</span></div>
      @if (pending().length === 0) { <div class="empty">No changes waiting.</div> }
      @for (f of pending(); track f.id) {
        <div class="deal">
          <div class="deal-main">
            <b>{{ productLabel[f.product] }} · {{ f.route }}</b> <tp-status [status]="f.status" />
            <div>{{ describe(f) }}</div>
            @if (current(f); as c) { <small>Today: {{ describe(c) }}</small> } @else { <small>New fee line</small> }
            <small class="block">Proposed by {{ f.proposedBy }} on {{ f.proposedAt | date: 'd MMM, HH:mm' }} · “{{ f.changeReason }}”</small>
          </div>
          @if (auth.has('FEES_CHECKER')) {
            <div class="deal-form">
              @if (f.proposedBy === auth.user()?.username) { <p class="hint">You proposed this change, so another checker must approve it.</p> }
              @else {
                <label class="field"><span>Comment</span><input [name]="'c' + f.id" [(ngModel)]="comment[f.id]" placeholder="Needed to reject" /></label>
                <div class="btn-row"><button class="btn primary" [disabled]="busy()" (click)="decide(f, true)">Approve</button><button class="btn danger" [disabled]="busy()" (click)="decide(f, false)">Reject</button></div>
              }
            </div>
          }
        </div>
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>Active fees</h2></div>
      <table class="grid">
        <thead><tr><th>Product</th><th>Rail</th><th class="num">%</th><th class="num">Min</th><th class="num">Max</th><th class="num">Fixed</th><th>Ccy</th><th>Approved by</th><th></th></tr></thead>
        <tbody>
          @for (f of active(); track f.id) {
            <tr><td>{{ productLabel[f.product] }}</td><td>{{ f.route }}</td><td class="num">{{ f.percentage | percent: '1.2-4' }}</td>
              <td class="num">{{ f.minAmount | number: '1.0-2' }}</td><td class="num">{{ f.maxAmount | number: '1.0-2' }}</td><td class="num">{{ f.fixedAmount | number: '1.0-2' }}</td>
              <td>{{ f.feeCurrency }}</td><td>{{ f.decidedBy || f.proposedBy }}</td>
              <td>@if (auth.has('FEES_MAKER')) { <button class="btn small" (click)="startChange(f)">Propose change</button> }</td></tr>
          }
        </tbody>
      </table>
    </section>

    <section class="card">
      <div class="card-head"><h2>History</h2></div>
      <table class="grid compact">
        <thead><tr><th>Product</th><th>Rail</th><th>Terms</th><th>Status</th><th>Proposed</th><th>Decided</th><th>Note</th></tr></thead>
        <tbody>
          @for (f of history(); track f.id) {
            <tr><td>{{ productLabel[f.product] }}</td><td>{{ f.route }}</td><td>{{ describe(f) }}</td><td><tp-status [status]="f.status" /></td>
              <td>{{ f.proposedBy }}</td><td>{{ f.decidedBy }} {{ f.decidedAt | date: 'd MMM' }}</td><td>{{ f.decisionComment || f.changeReason }}</td></tr>
          } @empty { <tr><td colspan="7" class="empty">No earlier versions.</td></tr> }
        </tbody>
      </table>
    </section>`,
})
export class FeesPage implements OnInit {
  protected auth = inject(AuthService);
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  protected rows = signal<FeeRow[]>([]);
  protected busy = signal(false);
  protected error = signal<string | null>(null);
  protected productLabel = PRODUCT_LABEL;
  protected products = ['LC', 'LG', 'IDC', 'OUTWARD_TRANSFER', 'FX'];
  draft: Draft | null = null;
  pct = 0;
  comment: Record<number, string> = {};

  protected pending = computed(() => this.rows().filter((f) => f.status === 'PENDING_APPROVAL'));
  protected active = computed(() => this.rows().filter((f) => f.status === 'ACTIVE'));
  protected history = computed(() => this.rows().filter((f) => f.status === 'INACTIVE' || f.status === 'REJECTED'));

  ngOnInit(): void { this.load(); }
  load(): void { this.http.get<FeeRow[]>('/api/fees').subscribe((r) => this.rows.set(r)); }

  current(f: FeeRow): FeeRow | undefined { return this.active().find((a) => a.product === f.product && a.route === f.route); }

  describe(f: FeeRow): string {
    const pct = (Number(f.percentage) * 100).toFixed(3).replace(/\.?0+$/, '');
    return `${pct}% (min ${f.minAmount}, max ${Number(f.maxAmount) === 0 ? 'none' : f.maxAmount}) + ${f.fixedAmount} ${f.feeCurrency} fixed`;
  }

  startNew(): void {
    this.error.set(null);
    this.pct = 0.1;
    this.draft = { replacesId: null, product: 'OUTWARD_TRANSFER', route: 'SWIFT', feeCurrency: 'EGP', fixedAmount: 0, percentage: 0, minAmount: 0, maxAmount: 0, changeReason: '' };
  }

  startChange(f: FeeRow): void {
    this.error.set(null);
    this.pct = Number(f.percentage) * 100;
    this.draft = { replacesId: f.id, product: f.product, route: f.route, feeCurrency: f.feeCurrency, fixedAmount: Number(f.fixedAmount), percentage: Number(f.percentage), minAmount: Number(f.minAmount), maxAmount: Number(f.maxAmount), changeReason: '' };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async propose(): Promise<void> {
    if (!this.draft) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.http.post('/api/fees/proposals', { ...this.draft, percentage: this.pct / 100 }));
      this.toast.show('Fee change sent to a fees checker for approval.');
      this.draft = null;
      this.load();
    } catch (e) { this.error.set(errorText(e)); } finally { this.busy.set(false); }
  }

  async decide(f: FeeRow, approve: boolean): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/fees/${f.id}/${approve ? 'approve' : 'reject'}`, { comment: this.comment[f.id] ?? null }));
      this.toast.show(approve ? 'Fee change approved. New requests use it from now on.' : 'Fee change rejected.', approve ? 'good' : 'info');
      this.load();
    } catch (e) { this.toast.show(errorText(e), 'bad'); } finally { this.busy.set(false); }
  }
}
