import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { PRODUCT_SHORT, STATUS_LABEL } from '../core/labels';
import { RequestSummary } from '../core/models';
import { RouteBadge, StatusChip } from '../shared/ui';

interface QueueItem { kind: 'REQUEST' | 'DEAL' | 'FEE'; id: number; nextStep: string; summary: any; }
interface Dashboard { countsByStatus: Record<string, number>; queue: QueueItem[]; recent: RequestSummary[]; myActionsToday: number; }

const TILE_ORDER = ['DRAFT', 'RETURNED', 'PENDING_BRANCH_CHECKER', 'PENDING_OPS_MAKER', 'PENDING_FX', 'PENDING_OPS_CHECKER', 'SUBMITTED', 'EXCEPTION', 'INVESTIGATION', 'BLOCKED', 'ACCEPTED', 'CREDITED', 'COMPLETED'];

@Component({
  selector: 'tp-dashboard',
  imports: [RouterLink, DecimalPipe, DatePipe, StatusChip, RouteBadge],
  template: `
    <div class="page-head">
      <div><h1>Good {{ greeting() }}, {{ firstName() }}</h1>
        <p class="sub">@if (data(); as d) { {{ d.queue.length === 0 ? 'Nothing is waiting for you right now.' : d.queue.length + (d.queue.length === 1 ? ' item is' : ' items are') + ' waiting for you.' }} } @else { Loading your work… }</p></div>
      @if (auth.has('BRANCH_MAKER')) { <a class="btn primary" routerLink="/requests/new">＋ New request</a> }
    </div>

    @if (data(); as d) {
      <section class="tiles">
        @for (t of tiles(); track t.status) {
          <a class="tile" [routerLink]="['/requests']" [queryParams]="{ status: t.status }">
            <span class="tile-n">{{ t.count }}</span><span class="tile-l">{{ label(t.status) }}</span>
          </a>
        }
        <div class="tile static"><span class="tile-n">{{ d.myActionsToday }}</span><span class="tile-l">My actions today</span></div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Waiting for me</h2><span class="count">{{ d.queue.length }}</span></div>
        @if (d.queue.length === 0) {
          <div class="empty">You're all caught up.</div>
        } @else {
          <table class="grid">
            <thead><tr><th>Reference</th><th>Type</th><th>Customer</th><th class="num">Amount</th><th>Rail</th><th>Next step</th><th></th></tr></thead>
            <tbody>
              @for (q of d.queue; track q.kind + q.id) {
                @if (q.kind === 'REQUEST') {
                  <tr class="clickable" [routerLink]="['/requests', q.id]">
                    <td><b>{{ q.summary.reference }}</b></td>
                    <td>{{ short(q.summary.product) }}</td>
                    <td>{{ q.summary.customerName }}<small class="block">{{ q.summary.counterpartyName }}</small></td>
                    <td class="num">{{ q.summary.amount | number: '1.2-2' }} {{ q.summary.currency }}</td>
                    <td><tp-route [route]="q.summary.route" [msg]="q.summary.messageType" /></td>
                    <td><tp-status [status]="q.summary.status" /></td>
                    <td><a class="btn small" [routerLink]="['/requests', q.id]">{{ q.nextStep }}</a></td>
                  </tr>
                } @else if (q.kind === 'DEAL') {
                  <tr class="clickable" routerLink="/fx">
                    <td><b>{{ q.summary.reference }}</b><small class="block">for {{ q.summary.requestReference }}</small></td>
                    <td>FX deal</td>
                    <td>{{ q.summary.customerName }}</td>
                    <td class="num">{{ q.summary.buyAmount | number: '1.2-2' }} {{ q.summary.buyCurrency }}<small class="block">from {{ q.summary.sellCurrency }}</small></td>
                    <td>—</td>
                    <td><tp-status [status]="q.summary.status" /></td>
                    <td><a class="btn small" routerLink="/fx">{{ q.nextStep }}</a></td>
                  </tr>
                } @else {
                  <tr class="clickable" routerLink="/fees">
                    <td><b>Fee change #{{ q.id }}</b></td><td>Fees</td>
                    <td>{{ short(q.summary.product) }} · {{ q.summary.route }}</td><td class="num">—</td><td>—</td>
                    <td><small>by {{ q.summary.proposedBy }}</small></td>
                    <td><a class="btn small" routerLink="/fees">{{ q.nextStep }}</a></td>
                  </tr>
                }
              }
            </tbody>
          </table>
        }
      </section>

      @if (d.recent.length) {
        <section class="card">
          <div class="card-head"><h2>Recent activity</h2><a routerLink="/requests" class="link">See all</a></div>
          <table class="grid">
            <thead><tr><th>Reference</th><th>Type</th><th>Customer</th><th class="num">Amount</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              @for (r of d.recent; track r.id) {
                <tr class="clickable" [routerLink]="['/requests', r.id]">
                  <td><b>{{ r.reference }}</b></td><td>{{ short(r.product) }}</td><td>{{ r.customerName || r.counterpartyName }}</td>
                  <td class="num">{{ r.amount | number: '1.2-2' }} {{ r.currency }}</td>
                  <td><tp-status [status]="r.status" /></td><td>{{ r.updatedAt | date: 'd MMM, HH:mm' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      }
    }`,
})
export class DashboardPage implements OnInit, OnDestroy {
  protected auth = inject(AuthService);
  private http = inject(HttpClient);
  protected data = signal<Dashboard | null>(null);
  private timer?: ReturnType<typeof setInterval>;

  protected firstName = computed(() => (this.auth.user()?.displayName ?? '').split(' ')[0]);
  protected greeting = computed(() => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; });
  protected tiles = computed(() => {
    const c = this.data()?.countsByStatus ?? {};
    return TILE_ORDER.filter((s) => c[s]).map((s) => ({ status: s, count: c[s] }));
  });

  ngOnInit(): void { this.load(); this.timer = setInterval(() => this.load(), 10000); }
  ngOnDestroy(): void { clearInterval(this.timer); }
  load(): void { this.http.get<Dashboard>('/api/dashboard').subscribe((d) => this.data.set(d)); }
  label(s: string) { return STATUS_LABEL[s] ?? s; }
  short(p: string) { return PRODUCT_SHORT[p] ?? p; }
}
