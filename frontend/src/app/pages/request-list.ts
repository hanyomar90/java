import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PRODUCT_LABEL, PRODUCT_SHORT, STATUS_LABEL } from '../core/labels';
import { RequestSummary } from '../core/models';
import { RouteBadge, StatusChip } from '../shared/ui';

@Component({
  selector: 'tp-request-list',
  imports: [FormsModule, RouterLink, DecimalPipe, DatePipe, StatusChip, RouteBadge],
  template: `
    <div class="page-head"><div><h1>Requests</h1><p class="sub">Search across every product. Branch users see their own branch.</p></div></div>
    <section class="card">
      <form class="filters" (ngSubmit)="search()">
        <label class="field grow"><span>Search</span><input name="q" [(ngModel)]="q" placeholder="Reference, customer or beneficiary" /></label>
        <label class="field"><span>Product</span>
          <select name="product" [(ngModel)]="product" (change)="search()"><option value="">All products</option>
            @for (p of products; track p) { <option [value]="p">{{ productLabel[p] }}</option> }</select></label>
        <label class="field"><span>Status</span>
          <select name="status" [(ngModel)]="status" (change)="search()"><option value="">All statuses</option>
            @for (s of statuses; track s) { <option [value]="s">{{ statusLabel[s] }}</option> }</select></label>
        <label class="field"><span>Rail</span>
          <select name="route" [(ngModel)]="route" (change)="search()"><option value="">Any</option><option value="PAPSS">PAPSS</option><option value="SWIFT">SWIFT</option><option value="NONE">No rail</option></select></label>
        <button class="btn">Search</button>
      </form>
      @if (rows() === null) { <div class="empty">Loading…</div> }
      @else if (rows()!.length === 0) { <div class="empty">No requests match these filters.</div> }
      @else {
        <table class="grid">
          <thead><tr><th>Reference</th><th>Product</th><th>Customer</th><th>Counterparty</th><th class="num">Amount</th><th>Rail</th><th>Status</th><th>Branch</th><th>Updated</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr class="clickable" [routerLink]="['/requests', r.id]">
                <td><b>{{ r.reference }}</b></td><td>{{ short[r.product] }}</td><td>{{ r.customerName }}</td>
                <td>{{ r.counterpartyName }}<small class="block">{{ r.counterpartyBankName }}</small></td>
                <td class="num">{{ r.amount | number: '1.2-2' }} {{ r.currency }}</td>
                <td><tp-route [route]="r.route" [msg]="r.messageType" /></td>
                <td><tp-status [status]="r.status" /></td><td>{{ r.branchCode || '—' }}</td>
                <td>{{ r.updatedAt | date: 'd MMM, HH:mm' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </section>`,
})
export class RequestListPage implements OnInit {
  private http = inject(HttpClient);
  private route_ = inject(ActivatedRoute);
  private router = inject(Router);
  protected rows = signal<RequestSummary[] | null>(null);
  protected products = Object.keys(PRODUCT_LABEL);
  protected productLabel = PRODUCT_LABEL;
  protected short = PRODUCT_SHORT;
  protected statusLabel = STATUS_LABEL;
  protected statuses = ['DRAFT', 'RETURNED', 'PENDING_BRANCH_CHECKER', 'PENDING_OPS_MAKER', 'PENDING_FX', 'PENDING_OPS_CHECKER', 'SUBMITTED', 'ACCEPTED', 'REJECTED', 'INVESTIGATION', 'BLOCKED', 'CANCELLED', 'COMPLETED', 'EXCEPTION', 'CREDITED', 'RETURNED_TO_SENDER'];
  q = ''; product = ''; status = ''; route = '';

  ngOnInit(): void {
    const p = this.route_.snapshot.queryParamMap;
    this.status = p.get('status') ?? '';
    this.product = p.get('product') ?? '';
    this.search();
  }

  search(): void {
    let params = new HttpParams();
    for (const [k, v] of Object.entries({ q: this.q, product: this.product, status: this.status, route: this.route })) if (v) params = params.set(k, v);
    this.router.navigate([], { queryParams: { status: this.status || null, product: this.product || null }, replaceUrl: true });
    this.http.get<RequestSummary[]>('/api/requests', { params }).subscribe((r) => this.rows.set(r));
  }
}
