import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/http';
import { ACTION_LABEL, DECISION_LABEL, PRODUCT_LABEL, ROLE_LABEL, VALUE_LABEL } from '../core/labels';
import { AllowedAction, RequestDetail, Role } from '../core/models';
import { ToastService } from '../core/toast.service';
import { RouteBadge, StatusChip } from '../shared/ui';

interface Step { key: string; label: string; state: 'done' | 'current' | 'todo' | 'stopped'; }

const DETAIL_LABELS: Record<string, string> = {
  expiryDate: 'Expiry date', expiryPlace: 'Place of expiry', latestShipmentDate: 'Latest shipment', tenor: 'Tenor', usanceDays: 'Usance days',
  tolerancePct: 'Tolerance %', incoterm: 'Incoterm', portOfLoading: 'Port of loading', portOfDischarge: 'Port of discharge',
  goodsDescription: 'Goods', documentsRequired: 'Documents required', partialShipments: 'Partial shipments', transhipment: 'Transhipment',
  confirmation: 'Confirmation', marginPct: 'Cash margin %', guaranteeType: 'Guarantee type', issueDate: 'Issue date', claimDays: 'Claim period (days)',
  rules: 'Rules', wordingReference: 'Wording', beneficiaryAddress: 'Beneficiary address', terms: 'Terms', collectionRef: 'Remitting bank ref',
  maturityDate: 'Maturity date', documentsReceived: 'Documents received', instructions: 'Instructions', purposeCode: 'Purpose', charges: 'Charges',
  remittanceInfo: 'Remittance info', creditAccount: 'Credit account', opsDecision: 'Ops recommendation',
};

@Component({
  selector: 'tp-request-detail',
  imports: [RouterLink, DecimalPipe, DatePipe, FormsModule, StatusChip, RouteBadge],
  template: `
    @if (det(); as x) {
      <div class="page-head">
        <div>
          <a class="back" routerLink="/requests">← Requests</a>
          <h1>{{ x.request.reference }} <tp-status [status]="x.request.status" /></h1>
          <p class="sub">{{ productLabel[x.request.product] }} ·
            @if (x.request.direction === 'INWARD') { {{ x.request.counterpartyName || '—' }} → {{ x.request.customerName || 'unknown account' }} }
            @else if (x.request.product === 'FX') { {{ x.request.customerName }} · {{ x.fields['accountCurrency'] }} → {{ x.request.currency }} }
            @else { {{ x.request.customerName || '—' }} → {{ x.request.counterpartyName || '—' }} } ·
            <b>{{ x.request.amount | number: '1.2-2' }} {{ x.request.currency }}</b></p>
        </div>
        <div class="head-right">
          <tp-route [route]="x.request.route" [msg]="x.request.messageType" />
          @if (x.canEdit) { <a class="btn" [routerLink]="['/requests', x.request.id, 'edit']">Edit</a> }
        </div>
      </div>

      <ol class="stepper" aria-label="Progress">
        @for (s of steps(); track s.key) { <li [class]="s.state"><span class="dot"></span>{{ s.label }}</li> }
      </ol>

      @if (x.allowedActions.length) {
        <section class="card action-panel">
          <h2>Your decision</h2>
          @for (a of x.allowedActions; track a.action) {
            @if (a.decisions.length) {
              <div class="decisions">
                @for (dd of a.decisions; track dd) {
                  <label class="radio"><input type="radio" name="decision" [value]="dd" [attr.value]="dd" [(ngModel)]="decision" /> {{ decisionLabel[dd] }}</label>
                }
              </div>
            }
          }
          <label class="field"><span>Comment <small>(needed to return or reject)</small></span>
            <textarea rows="2" [(ngModel)]="comment" placeholder="What should the next person know?"></textarea></label>
          @if (actionError()) { <p class="note bad" role="alert">{{ actionError() }}</p> }
          <div class="btn-row">
            @for (a of x.allowedActions; track a.action) {
              <button class="btn" [class.primary]="a.action === 'APPROVE' || a.action === 'SUBMIT'" [class.danger]="a.action === 'REJECT'"
                      [disabled]="busy()" (click)="act(a)">{{ a.label }}</button>
            }
          </div>
          @if (x.request.status === 'PENDING_OPS_CHECKER' && x.request.direction === 'OUTWARD') {
            <p class="hint">Authorizing debits {{ x.fields['accountCurrency'] }} account {{ x.fields['debitAccount'] }}, posts the fee and sends {{ x.request.messageType }} by {{ x.request.route }}. The system re-checks the integrity hash{{ screeningOld() ? ' and re-screens because the result is older than 24 hours' : '' }}.</p>
          }
        </section>
      } @else if (x.blockedReason) {
        <p class="note info">{{ x.blockedReason }}</p>
      } @else if (waitingFor()) {
        <p class="note info">{{ waitingFor() }}</p>
      }

      <div class="detail-grid">
        <section class="card">
          <h2>Parties</h2>
          <dl class="kv">
            <dt>Customer</dt><dd>{{ x.request.customerName || '—' }} <small>CIF {{ x.fields['customerCif'] || '—' }}</small></dd>
            <dt>{{ x.request.direction === 'INWARD' ? 'Credit account' : 'Debit account' }}</dt><dd>{{ x.fields['debitAccount'] || '—' }} <small>{{ x.fields['accountCurrency'] }}</small></dd>
            @if (x.request.product !== 'FX') {
              <dt>{{ x.request.product === 'IDC' ? 'Drawer' : x.request.direction === 'INWARD' ? 'Sender' : 'Beneficiary' }}</dt><dd>{{ x.request.counterpartyName }}</dd>
              <dt>Bank</dt><dd>{{ x.request.counterpartyBankName || '—' }} <small>{{ x.fields['counterpartyBankBic'] }} · {{ x.fields['counterpartyCountry'] }}</small></dd>
              @if (x.fields['counterpartyAccount'] && x.request.direction !== 'INWARD') { <dt>Account</dt><dd>{{ x.fields['counterpartyAccount'] }}</dd> }
            }
            <dt>Branch</dt><dd>{{ x.request.branchCode || '—' }}</dd>
            <dt>Created by</dt><dd>{{ x.request.createdBy }} <small>{{ x.request.createdAt | date: 'd MMM y, HH:mm' }}</small></dd>
          </dl>
        </section>

        <section class="card">
          <h2>Money</h2>
          <dl class="kv">
            <dt>Amount</dt><dd><b>{{ x.request.amount | number: '1.2-2' }} {{ x.request.currency }}</b></dd>
            @if (x.fields['feeAmount'] !== null) { <dt>Fee</dt><dd>{{ x.fields['feeAmount'] | number: '1.2-2' }} {{ x.fields['feeCurrency'] }}</dd> }
            @if (x.fields['holdAmount']) { <dt>Funds on hold</dt><dd>{{ x.fields['holdAmount'] | number: '1.2-2' }} {{ x.fields['accountCurrency'] }}</dd> }
            @if (x.fields['fxRate']) { <dt>FX rate</dt><dd>{{ x.fields['fxRate'] | number: '1.4-8' }} <small>{{ x.fields['fxSource'] }}</small></dd> }
            @if (x.fields['debitAmount']) { <dt>{{ x.request.direction === 'INWARD' ? 'Credited' : 'Debited' }}</dt><dd>{{ x.fields['debitAmount'] | number: '1.2-2' }} {{ x.fields['accountCurrency'] }}</dd> }
            <dt>Rail</dt><dd><tp-route [route]="x.request.route" [msg]="x.request.messageType" /><small class="block">{{ x.fields['routeReason'] }}</small></dd>
            @if (x.fields['uetr']) { <dt>UETR</dt><dd><code>{{ x.fields['uetr'] }}</code></dd> }
            @if (x.fields['networkRef']) { <dt>Network ref</dt><dd><code>{{ x.fields['networkRef'] }}</code></dd> }
          </dl>
        </section>

        <section class="card">
          <h2>{{ productLabel[x.request.product] }} terms</h2>
          <dl class="kv">
            @for (e of terms(); track e.key) {
              <dt>{{ detailLabel(e.key) }}</dt><dd class="pre">{{ fmt(e.key, e.value) }}</dd>
            } @empty { <dt>—</dt><dd>No product terms</dd> }
          </dl>
        </section>

        <section class="card">
          <h2>Compliance</h2>
          <dl class="kv">
            <dt>Screening</dt><dd><span class="chip" [class]="'chip ' + (x.fields['screeningStatus'] === 'CLEAR' ? 'good' : x.fields['screeningStatus'] ? 'bad' : 'muted')">{{ x.fields['screeningStatus'] || 'Not screened yet' }}</span>
              <small class="block">{{ x.fields['screeningEngine'] }} · {{ x.fields['screeningNote'] }}</small></dd>
            @if (x.fields['screenedAt']) { <dt>Screened at</dt><dd>{{ x.fields['screenedAt'] | date: 'd MMM y, HH:mm' }}</dd> }
            @if (x.fields['integrityHash']) { <dt>Integrity hash</dt><dd><code>{{ x.fields['integrityHash'].substring(0, 16) }}…</code></dd> }
          </dl>
          @if (x.deals.length) {
            <h3>FX deal</h3>
            @for (dl of x.deals; track dl.id) {
              <p>{{ dl.reference }} <span class="chip" [class]="'chip ' + (dl.status === 'BOOKED' ? 'good' : dl.status === 'REJECTED' || dl.status === 'CANCELLED' ? 'bad' : 'info')">{{ dl.status }}</span>
                · buy {{ dl.buyAmount | number: '1.2-2' }} {{ dl.buyCurrency }} @if (dl.customerRate) { at {{ dl.customerRate | number: '1.4-6' }} = {{ dl.sellAmount | number: '1.2-2' }} {{ dl.sellCurrency }} }</p>
            }
          }
        </section>
      </div>

      <section class="card">
        <h2>Documents</h2>
        @if (x.documents.length === 0) { <p class="hint">No documents attached.</p> }
        <ul class="docs">
          @for (doc of x.documents; track doc.id) {
            <li><span>📄 {{ doc.fileName }}</span><small>{{ doc.sizeBytes / 1024 | number: '1.0-0' }} KB · {{ doc.uploadedBy }}</small>
              <button class="link" (click)="openDoc(doc.id)">Open</button></li>
          }
        </ul>
      </section>

      <div class="detail-grid two">
        <section class="card">
          <h2>Audit trail</h2>
          <ol class="timeline">
            @for (a of x.actions; track a.id) {
              <li>
                <div class="t-head"><b>{{ actionLabel(a.actionCode) }}</b><span>{{ a.createdAt | date: 'd MMM, HH:mm:ss' }}</span></div>
                <div class="t-body">{{ a.actor }} · {{ roleLabel(a.actorRole) }}@if (a.toStatus && a.toStatus !== a.fromStatus) { <span aria-hidden="true">→</span> <tp-status [status]="a.toStatus" /> }</div>
                @if (a.comment) { <div class="t-comment">“{{ a.comment }}”</div> }
              </li>
            }
          </ol>
        </section>
        <section class="card">
          <h2>Messages and postings</h2>
          @for (msg of x.messages; track msg.id) {
            <details class="msg">
              <summary><span class="dir" [class.in]="msg.direction === 'IN'">{{ msg.direction === 'IN' ? '⇣ IN' : '⇡ OUT' }}</span> <b>{{ msg.messageType }}</b> · {{ msg.rail }} · {{ msg.createdAt | date: 'HH:mm:ss' }}</summary>
              <pre>{{ msg.payload }}</pre>
            </details>
          } @empty { <p class="hint">No rail messages yet. They appear after authorization.</p> }
          @if (x.postings.length) {
            <table class="grid compact">
              <thead><tr><th>Core posting</th><th>Account</th><th class="num">Amount</th><th>Ref</th></tr></thead>
              <tbody>
                @for (p of x.postings; track p.coreRef) {
                  <tr><td>{{ p.operation }}</td><td>{{ p.accountNo || 'suspense' }}</td><td class="num">{{ p.amount | number: '1.2-2' }} {{ p.currency }}</td><td><code>{{ p.coreRef }}</code></td></tr>
                }
              </tbody>
            </table>
          }
        </section>
      </div>
    } @else if (loadError()) {
      <p class="note bad">{{ loadError() }}</p>
    } @else {
      <div class="empty">Loading…</div>
    }`,
})
export class RequestDetailPage implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  readonly id = input.required<string>();

  protected det = signal<RequestDetail | null>(null);
  protected loadError = signal<string | null>(null);
  protected busy = signal(false);
  protected actionError = signal<string | null>(null);
  protected productLabel = PRODUCT_LABEL;
  protected decisionLabel = DECISION_LABEL;
  comment = '';
  decision: string | null = null;
  private timer?: ReturnType<typeof setInterval>;

  /** Product terms in the order of the capture form, empty values left out. */
  protected terms = computed(() => {
    const d = this.det()?.fields.details ?? {};
    const order = Object.keys(DETAIL_LABELS);
    return Object.entries(d)
      .filter(([, v]) => v !== null && v !== '' && v !== undefined)
      .sort(([a], [b]) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999))
      .map(([key, value]) => ({ key, value }));
  });

  protected screeningOld = computed(() => {
    const at = this.det()?.fields['screenedAt'];
    return at ? Date.now() - new Date(at).getTime() > 24 * 3600 * 1000 : false;
  });

  protected waitingFor = computed(() => {
    const x = this.det();
    if (!x) return null;
    const who: Record<string, string> = {
      DRAFT: 'This draft is waiting for the branch maker to submit it.',
      RETURNED: 'Returned to the branch maker for correction.',
      PENDING_BRANCH_CHECKER: 'Waiting for the branch checker.',
      PENDING_OPS_MAKER: 'Waiting for Central Operations review.',
      PENDING_FX: 'Waiting for Capital Market to price and book the FX deal.',
      PENDING_OPS_CHECKER: 'Waiting for the Central Operations checker to authorize.',
      SUBMITTED: `Sent by ${x.request.route}. Waiting for the network's answer; this page refreshes by itself.`,
      INVESTIGATION: 'No final status from the network. Central Operations is following up. No automatic reversal is made.',
      EXCEPTION: 'Inward exception: waiting for Central Operations to recommend release or return.',
    };
    return who[x.request.status] ?? null;
  });

  protected steps = computed<Step[]>(() => {
    const x = this.det();
    if (!x) return [];
    const st = x.request.status;
    if (x.request.direction === 'INWARD') {
      const order = ['RECEIVED', 'EXCEPTION', 'PENDING_OPS_CHECKER', 'DONE'];
      const labels = ['Received & screened', 'Ops maker review', 'Ops checker decision', st === 'RETURNED_TO_SENDER' ? 'Returned to sender' : 'Credited'];
      const idx = st === 'EXCEPTION' ? 1 : st === 'PENDING_OPS_CHECKER' ? 2 : 3;
      return order.map((k, i) => ({ key: k, label: labels[i], state: i < idx ? 'done' : i === idx ? (idx === 3 ? (st === 'CREDITED' ? 'done' : 'stopped') : 'current') : 'todo' }));
    }
    const fx = x.request.product === 'FX';
    const needsFx = x.fields['needsCapitalMarketDeal'] || x.deals.length > 0;
    const chain: [string, string][] = fx
      ? [['DRAFT', 'Branch maker'], ['PENDING_BRANCH_CHECKER', 'Branch checker'], ['PENDING_FX', 'Capital market'], ['COMPLETED', 'Booked']]
      : [['DRAFT', 'Branch maker'], ['PENDING_BRANCH_CHECKER', 'Branch checker'], ['PENDING_OPS_MAKER', 'Central ops maker'],
         ...(needsFx ? [['PENDING_FX', 'Capital market FX'] as [string, string]] : []),
         ['PENDING_OPS_CHECKER', 'Central ops checker'], ['SUBMITTED', `Sent by ${x.request.route}`], ['ACCEPTED', 'Confirmed']];
    const keys = chain.map((c) => c[0]);
    let idx = keys.indexOf(st === 'RETURNED' ? 'DRAFT' : st);
    let stopped = false;
    if (['BLOCKED', 'CANCELLED', 'REJECTED'].includes(st)) {
      stopped = true;
      const last = [...x.actions].reverse().find((a) => a.fromStatus && keys.includes(a.fromStatus));
      idx = last ? keys.indexOf(last.fromStatus) : 0;
      if (st === 'REJECTED') idx = keys.indexOf('ACCEPTED');
    }
    if (st === 'INVESTIGATION') { idx = keys.indexOf('ACCEPTED'); }
    if (st === 'ACCEPTED' || st === 'COMPLETED') idx = keys.length;
    return chain.map(([k, l], i) => ({
      key: k, label: stopped && i === idx ? `${l} · ${st === 'BLOCKED' ? 'blocked' : 'rejected'}` : l,
      state: i < idx ? 'done' : i === idx ? (stopped ? 'stopped' : 'current') : 'todo',
    }));
  });

  ngOnInit(): void {
    this.load();
    this.timer = setInterval(() => { if (['SUBMITTED', 'PENDING_FX'].includes(this.det()?.request.status ?? '')) this.load(); }, 3000);
  }
  ngOnDestroy(): void { clearInterval(this.timer); }

  load(): void {
    this.http.get<RequestDetail>(`/api/requests/${this.id()}`).subscribe({
      next: (d) => this.det.set(d),
      error: (e) => this.loadError.set(errorText(e)),
    });
  }

  async act(a: AllowedAction): Promise<void> {
    this.actionError.set(null);
    if (a.needsComment && !this.comment.trim() && (a.action === 'RETURN' || a.action === 'REJECT')) {
      this.actionError.set('Add a comment so the maker knows what to change.');
      return;
    }
    if (a.decisions.length && !this.decision) {
      this.actionError.set('Choose one of the options above first.');
      return;
    }
    if (a.action === 'REJECT' && !confirm('Reject this request? It cannot be reopened, and any hold on the customer’s funds is released.')) return;
    this.busy.set(true);
    try {
      const ref = this.det()!.request.reference;
      const res = await firstValueFrom(this.http.post<{ status: string }>(`/api/requests/${this.id()}/actions`, { action: a.action, comment: this.comment || null, decision: this.decision }));
      this.toast.show(`${ref}: ${a.label.toLowerCase()} done. Now ${res.status.toLowerCase().replaceAll('_', ' ')}.`);
      this.comment = '';
      this.decision = null;
      this.load();
    } catch (e) {
      this.actionError.set(errorText(e));
    } finally {
      this.busy.set(false);
    }
  }

  async openDoc(docId: number): Promise<void> {
    const blob = await firstValueFrom(this.http.get(`/api/requests/${this.id()}/documents/${docId}`, { responseType: 'blob' }));
    window.open(URL.createObjectURL(blob), '_blank');
  }

  detailLabel(k: string): string { return DETAIL_LABELS[k] ?? k; }
  actionLabel(k: string): string { return ACTION_LABEL[k] ?? k; }
  roleLabel(r: string): string { return ROLE_LABEL[r as Role] ?? (r === 'SYSTEM' ? 'System' : r); }
  fmt(k: string, v: unknown): string { return v === true ? 'Yes' : v === false ? 'No' : VALUE_LABEL[k]?.[String(v)] ?? String(v); }
}
