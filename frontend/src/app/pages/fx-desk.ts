import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { errorText } from '../core/http';
import { PRODUCT_SHORT } from '../core/labels';
import { Deal } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusChip } from '../shared/ui';

@Component({
  selector: 'tp-fx-desk',
  imports: [FormsModule, DecimalPipe, DatePipe, RouterLink, StatusChip],
  template: `
    <div class="page-head"><div><h1>FX desk</h1><p class="sub">Capital Market prices and books the FX deals behind SWIFT payments, LC margins and customer conversions. Each deal needs two different people.</p></div></div>

    <section class="card">
      <div class="card-head"><h2>To price</h2><span class="count">{{ toPrice().length }}</span></div>
      @if (toPrice().length === 0) { <div class="empty">No deals waiting for a price.</div> }
      @for (d of toPrice(); track d.id) {
        <div class="deal">
          <div class="deal-main">
            <b>{{ d.reference }}</b> <tp-status [status]="d.expired ? 'REQUESTED' : d.status" />@if (d.expired) { <span class="chip warn">Price expired</span> }
            <div>{{ d.customerName }} buys <b>{{ d.buyAmount | number: '1.2-2' }} {{ d.buyCurrency }}</b> and pays in {{ d.sellCurrency }}</div>
            <small>For <a [routerLink]="['/requests', d.requestId]">{{ d.requestReference }}</a> ({{ short[d.product] }}) · branch {{ d.branchCode }} · requested {{ d.requestedAt | date: 'HH:mm' }} · market {{ d.indicativeRate | number: '1.4-6' }}</small>
          </div>
          @if (auth.has('CM_MAKER')) {
            <form class="deal-form" (ngSubmit)="price(d)">
              <label class="field"><span>Interbank rate ({{ d.sellCurrency }} per {{ d.buyCurrency }})</span><input type="number" step="0.000001" [name]="'r' + d.id" [(ngModel)]="rate[d.id]" required /></label>
              <label class="field"><span>Margin (bps)</span><input type="number" step="1" min="0" max="500" [name]="'m' + d.id" [(ngModel)]="margin[d.id]" /></label>
              <div class="calc">Customer rate <b>{{ customerRate(d.id) | number: '1.4-6' }}</b><br />Customer pays <b>{{ (customerRate(d.id) * d.buyAmount) | number: '1.2-2' }} {{ d.sellCurrency }}</b></div>
              <button class="btn primary" [disabled]="busy()">Price deal</button>
            </form>
          }
        </div>
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>To approve and book</h2><span class="count">{{ toApprove().length }}</span></div>
      @if (toApprove().length === 0) { <div class="empty">No priced deals waiting.</div> }
      @for (d of toApprove(); track d.id) {
        <div class="deal">
          <div class="deal-main">
            <b>{{ d.reference }}</b> <tp-status [status]="d.status" />
            <div>{{ d.customerName }} buys <b>{{ d.buyAmount | number: '1.2-2' }} {{ d.buyCurrency }}</b> at <b>{{ d.customerRate | number: '1.4-6' }}</b> = {{ d.sellAmount | number: '1.2-2' }} {{ d.sellCurrency }}</div>
            <small>Interbank {{ d.interbankRate | number: '1.4-6' }} + {{ d.marginBps }} bps · priced by {{ d.pricedBy }} · valid until {{ d.validUntil | date: 'HH:mm' }} · for <a [routerLink]="['/requests', d.requestId]">{{ d.requestReference }}</a></small>
          </div>
          @if (auth.has('CM_CHECKER')) {
            <div class="deal-form">
              <label class="field"><span>Comment</span><input [name]="'c' + d.id" [(ngModel)]="comment[d.id]" placeholder="Needed to reject" /></label>
              @if (d.pricedBy === auth.user()?.username) { <p class="hint">You priced this deal, so another checker must approve it.</p> }
              @else {
                <div class="btn-row"><button class="btn primary" [disabled]="busy()" (click)="decide(d, true)">Approve and book</button>
                  <button class="btn danger" [disabled]="busy()" (click)="decide(d, false)">Reject</button></div>
              }
            </div>
          }
        </div>
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>Recent deals</h2></div>
      <table class="grid">
        <thead><tr><th>Deal</th><th>Request</th><th>Customer</th><th class="num">Buy</th><th class="num">Rate</th><th class="num">Sell</th><th>Status</th><th>Priced / decided by</th></tr></thead>
        <tbody>
          @for (d of done(); track d.id) {
            <tr><td><b>{{ d.reference }}</b></td><td><a [routerLink]="['/requests', d.requestId]">{{ d.requestReference }}</a></td><td>{{ d.customerName }}</td>
              <td class="num">{{ d.buyAmount | number: '1.2-2' }} {{ d.buyCurrency }}</td><td class="num">{{ d.customerRate | number: '1.4-6' }}</td>
              <td class="num">{{ d.sellAmount | number: '1.2-2' }} {{ d.sellCurrency }}</td><td><tp-status [status]="d.status" /></td><td>{{ d.pricedBy || '—' }} / {{ d.decidedBy || '—' }}</td></tr>
          } @empty { <tr><td colspan="8" class="empty">No deals yet.</td></tr> }
        </tbody>
      </table>
    </section>`,
})
export class FxDeskPage implements OnInit, OnDestroy {
  protected auth = inject(AuthService);
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  protected deals = signal<Deal[]>([]);
  protected busy = signal(false);
  protected short = PRODUCT_SHORT;
  rate: Record<number, number> = {};
  margin: Record<number, number> = {};
  comment: Record<number, string> = {};
  private timer?: ReturnType<typeof setInterval>;

  protected toPrice = computed(() => this.deals().filter((d) => d.status === 'REQUESTED' || (d.status === 'PRICED' && d.expired)));
  protected toApprove = computed(() => this.deals().filter((d) => d.status === 'PRICED' && !d.expired));
  protected done = computed(() => this.deals().filter((d) => !['REQUESTED', 'PRICED'].includes(d.status)).slice(0, 20));

  ngOnInit(): void { this.load(); this.timer = setInterval(() => this.load(), 10000); }
  ngOnDestroy(): void { clearInterval(this.timer); }

  load(): void {
    this.http.get<Deal[]>('/api/fx/deals').subscribe((ds) => {
      for (const d of ds) {
        if (this.rate[d.id] === undefined) this.rate[d.id] = Number(d.indicativeRate);
        if (this.margin[d.id] === undefined) this.margin[d.id] = 25;
      }
      this.deals.set(ds);
    });
  }

  customerRate(id: number): number { return (this.rate[id] ?? 0) * (1 + (this.margin[id] ?? 0) / 10000); }

  async price(d: Deal): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/fx/deals/${d.id}/price`, { interbankRate: this.rate[d.id], marginBps: this.margin[d.id] }));
      this.toast.show(`${d.reference} priced. It now needs a Capital Market checker.`);
      this.load();
    } catch (e) { this.toast.show(errorText(e), 'bad'); } finally { this.busy.set(false); }
  }

  async decide(d: Deal, approve: boolean): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/fx/deals/${d.id}/${approve ? 'approve' : 'reject'}`, { comment: this.comment[d.id] ?? null }));
      this.toast.show(approve ? `${d.reference} booked. ${d.requestReference} moves on.` : `${d.reference} rejected and ${d.requestReference} returned to the branch.`, approve ? 'good' : 'info');
      this.load();
    } catch (e) { this.toast.show(errorText(e), 'bad'); } finally { this.busy.set(false); }
  }
}
