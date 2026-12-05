import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/http';
import { PRODUCT_LABEL, PRODUCTS_FOR_CAPTURE } from '../core/labels';
import { Account, Bank, DocumentView, Preview, Product, RequestDetail } from '../core/models';
import { ToastService } from '../core/toast.service';
import { RouteBadge } from '../shared/ui';

interface FieldDef {
  key: string; label: string; type: 'text' | 'date' | 'number' | 'select' | 'textarea' | 'checkbox';
  options?: { v: string; l: string }[]; hint?: string; required?: boolean; wide?: boolean;
  showIf?: (d: Record<string, any>) => boolean;
}

const opt = (...pairs: [string, string][]) => pairs.map(([v, l]) => ({ v, l }));

const PRODUCT_FIELDS: Record<string, { title: string; fields: FieldDef[] }> = {
  LC: {
    title: 'Letter of credit terms',
    fields: [
      { key: 'expiryDate', label: 'Expiry date', type: 'date', required: true },
      { key: 'expiryPlace', label: 'Place of expiry', type: 'text', hint: 'City or country' },
      { key: 'latestShipmentDate', label: 'Latest shipment date', type: 'date', hint: 'On or before the expiry date' },
      { key: 'tenor', label: 'Tenor', type: 'select', options: opt(['SIGHT', 'At sight'], ['USANCE', 'Usance (deferred)']) },
      { key: 'usanceDays', label: 'Usance days', type: 'number', showIf: (d) => d['tenor'] === 'USANCE' },
      { key: 'tolerancePct', label: 'Amount tolerance %', type: 'number', hint: 'Plus or minus' },
      { key: 'incoterm', label: 'Incoterm', type: 'select', options: opt(['FOB', 'FOB'], ['CFR', 'CFR'], ['CIF', 'CIF'], ['EXW', 'EXW'], ['DAP', 'DAP'], ['FCA', 'FCA']) },
      { key: 'portOfLoading', label: 'Port of loading', type: 'text' },
      { key: 'portOfDischarge', label: 'Port of discharge', type: 'text' },
      { key: 'goodsDescription', label: 'Description of goods', type: 'textarea', required: true, wide: true },
      { key: 'documentsRequired', label: 'Documents required', type: 'textarea', required: true, wide: true, hint: 'One per line, for example commercial invoice, bill of lading, certificate of origin' },
      { key: 'partialShipments', label: 'Partial shipments allowed', type: 'checkbox' },
      { key: 'transhipment', label: 'Transhipment allowed', type: 'checkbox' },
      { key: 'confirmation', label: 'Confirmation', type: 'select', options: opt(['Without', 'Without'], ['May add', 'May add'], ['Confirm', 'Confirm']) },
      { key: 'marginPct', label: 'Cash margin %', type: 'number', hint: 'Held now, debited at issuance' },
    ],
  },
  LG: {
    title: 'Guarantee terms',
    fields: [
      { key: 'guaranteeType', label: 'Guarantee type', type: 'select', required: true, options: opt(['BID', 'Bid bond'], ['PERFORMANCE', 'Performance'], ['ADVANCE_PAYMENT', 'Advance payment'], ['FINANCIAL', 'Financial / payment']) },
      { key: 'issueDate', label: 'Issue date', type: 'date' },
      { key: 'expiryDate', label: 'Expiry date', type: 'date', required: true },
      { key: 'claimDays', label: 'Claim period (days)', type: 'number' },
      { key: 'rules', label: 'Governing rules', type: 'select', options: opt(['URDG 758', 'URDG 758'], ['ISP98', 'ISP98'], ['LOCAL LAW', 'Local law']) },
      { key: 'wordingReference', label: 'Wording reference', type: 'text', hint: 'Standard wording ID or attach the beneficiary’s wording' },
      { key: 'marginPct', label: 'Cash margin %', type: 'number' },
      { key: 'beneficiaryAddress', label: 'Beneficiary address', type: 'textarea', wide: true },
    ],
  },
  IDC: {
    title: 'Collection details',
    fields: [
      { key: 'terms', label: 'Terms', type: 'select', required: true, options: opt(['DP', 'D/P · documents against payment'], ['DA', 'D/A · documents against acceptance']) },
      { key: 'collectionRef', label: 'Remitting bank’s reference', type: 'text', required: true },
      { key: 'maturityDate', label: 'Maturity date', type: 'date', required: true, showIf: (d) => d['terms'] === 'DA' },
      { key: 'documentsReceived', label: 'Documents received', type: 'textarea', wide: true, hint: 'As listed in the collection instruction' },
      { key: 'instructions', label: 'Special instructions', type: 'textarea', wide: true, hint: 'Protest, charges, waiver of charges' },
    ],
  },
  OUTWARD_TRANSFER: {
    title: 'Payment details',
    fields: [
      { key: 'purposeCode', label: 'Purpose of payment', type: 'select', required: true, options: opt(['GDDS', 'Goods (trade)'], ['SERV', 'Services'], ['SUPP', 'Supplier payment'], ['EDUC', 'Education'], ['MDCS', 'Medical'], ['FAMI', 'Family support']) },
      { key: 'charges', label: 'Charges', type: 'select', options: opt(['SHA', 'SHA · shared'], ['OUR', 'OUR · customer pays all'], ['BEN', 'BEN · beneficiary pays']) },
      { key: 'remittanceInfo', label: 'Message to beneficiary', type: 'text', wide: true, hint: 'Invoice number or reason, up to 140 characters' },
    ],
  },
  FX: { title: 'Deal details', fields: [] },
};

const CPTY_LABELS: Record<string, { name: string; bank: string; account?: string }> = {
  LC: { name: 'Beneficiary (seller)', bank: 'Advising bank' },
  LG: { name: 'Beneficiary', bank: 'Advising bank' },
  IDC: { name: 'Drawer (seller)', bank: 'Remitting bank' },
  OUTWARD_TRANSFER: { name: 'Beneficiary name', bank: 'Beneficiary bank', account: 'Account number or IBAN' },
};

@Component({
  selector: 'tp-request-form',
  imports: [FormsModule, RouterLink, DecimalPipe, RouteBadge],
  template: `
    <div class="page-head">
      <div>
        <a class="back" [routerLink]="id() ? ['/requests', id()] : ['/']">← Back</a>
        <h1>{{ id() ? 'Edit ' + reference() : 'New request' }}</h1>
        <p class="sub">{{ product() ? productLabel[product()!] : 'Choose what you want to capture.' }}</p>
      </div>
    </div>

    @if (!product()) {
      <section class="product-grid">
        @for (p of productsForCapture; track p.code) {
          <button class="product-tile" (click)="choose(p.code)"><b>{{ p.title }}</b><span>{{ p.blurb }}</span></button>
        }
      </section>
    } @else {
      @if (returnComment()) { <p class="note warn"><b>Returned for correction:</b> {{ returnComment() }}</p> }
      @if (error()) { <p class="note bad" role="alert">{{ error() }}</p> }
      <div class="form-layout">
        <form class="stack" (input)="changed()" (change)="changed()" (ngSubmit)="save(true)">
          <section class="card">
            <h2>Customer</h2>
            <div class="form-grid">
              <label class="field wide"><span>Debit account <i>*</i></span>
                <select name="debitAccount" [(ngModel)]="m.debitAccount" required>
                  <option [ngValue]="null" disabled>Choose the customer's account</option>
                  @for (a of accounts(); track a.accountNo) {
                    <option [ngValue]="a.accountNo" [disabled]="a.accountStatus !== 'ACTIVE'">{{ a.customerName }} · {{ a.accountNo }} · {{ a.currency }} · available {{ (a.balance - a.heldAmount) | number: '1.0-0' }}{{ a.accountStatus !== 'ACTIVE' ? ' · ' + a.accountStatus : '' }}</option>
                  }
                </select>
              </label>
            </div>
          </section>

          @if (product() !== 'FX') {
            <section class="card">
              <h2>{{ product() === 'IDC' ? 'Remitting side' : 'Beneficiary' }}</h2>
              <div class="form-grid">
                <label class="field"><span>{{ cpty().name }} <i>*</i></span><input name="cptyName" [(ngModel)]="m.counterpartyName" required /></label>
                <label class="field"><span>{{ cpty().bank }} <i>*</i></span>
                  <select name="bic" [(ngModel)]="m.counterpartyBankBic" required>
                    <option [ngValue]="null" disabled>Choose a bank</option>
                    @for (b of banks(); track b.bic) {
                      <option [ngValue]="b.bic">{{ b.bankName }} · {{ b.bic }} · {{ b.country }}{{ b.papssParticipant ? ' · PAPSS' : '' }}{{ b.allowed ? '' : ' · not allowed' }}</option>
                    }
                  </select>
                </label>
                @if (cpty().account) {
                  <label class="field"><span>{{ cpty().account }} <i>*</i></span><input name="cptyAcct" [(ngModel)]="m.counterpartyAccount" /></label>
                }
                <label class="field"><span>Country</span><input name="cptyCountry" [(ngModel)]="m.counterpartyCountry" maxlength="2" placeholder="From the bank if empty" /></label>
              </div>
            </section>
          }

          <section class="card">
            <h2>{{ product() === 'FX' ? 'Deal' : 'Amount' }}</h2>
            <div class="form-grid">
              <label class="field"><span>{{ product() === 'FX' ? 'Customer buys (amount)' : 'Amount' }} <i>*</i></span>
                <input name="amount" type="number" min="0" step="0.01" [(ngModel)]="m.amount" required />
                @if (m.amount) { <small class="amount-words">{{ m.amount | number: '1.2-2' }} {{ m.currency }}</small> }</label>
              <label class="field"><span>Currency <i>*</i></span>
                <select name="currency" [(ngModel)]="m.currency">
                  @for (c of currencies(); track c) { <option [value]="c">{{ c }}{{ papssCcys().includes(c) ? ' · PAPSS' : '' }}</option> }
                </select></label>
              @if (product() === 'FX') {
                <label class="field wide"><span>Credit account (receives the bought currency) <i>*</i></span>
                  <select name="creditAccount" [(ngModel)]="d['creditAccount']">
                    <option [ngValue]="undefined" disabled>Choose an account in {{ m.currency }}</option>
                    @for (a of creditAccounts(); track a.accountNo) { <option [ngValue]="a.accountNo">{{ a.customerName }} · {{ a.accountNo }} · {{ a.currency }}</option> }
                  </select></label>
              }
            </div>
          </section>

          @if (productFields().fields.length) {
            <section class="card">
              <h2>{{ productFields().title }}</h2>
              <div class="form-grid">
                @for (f of productFields().fields; track f.key) {
                  @if (!f.showIf || f.showIf(d)) {
                    @switch (f.type) {
                      @case ('checkbox') {
                        <label class="check"><input type="checkbox" [name]="f.key" [attr.name]="f.key" [(ngModel)]="d[f.key]" /> {{ f.label }}</label>
                      }
                      @case ('select') {
                        <label class="field" [class.wide]="f.wide"><span>{{ f.label }} @if (f.required) {<i>*</i>}</span>
                          <select [name]="f.key" [attr.name]="f.key" [(ngModel)]="d[f.key]">
                            <option [ngValue]="undefined" disabled>Choose…</option>
                            @for (o of f.options; track o.v) { <option [value]="o.v">{{ o.l }}</option> }
                          </select>@if (f.hint) {<small>{{ f.hint }}</small>}</label>
                      }
                      @case ('textarea') {
                        <label class="field" [class.wide]="f.wide"><span>{{ f.label }} @if (f.required) {<i>*</i>}</span>
                          <textarea [name]="f.key" [attr.name]="f.key" rows="3" [(ngModel)]="d[f.key]"></textarea>@if (f.hint) {<small>{{ f.hint }}</small>}</label>
                      }
                      @default {
                        <label class="field" [class.wide]="f.wide"><span>{{ f.label }} @if (f.required) {<i>*</i>}</span>
                          <input [type]="f.type" [name]="f.key" [attr.name]="f.key" [(ngModel)]="d[f.key]" />@if (f.hint) {<small>{{ f.hint }}</small>}</label>
                      }
                    }
                  }
                }
              </div>
            </section>
          }

          @if (product() !== 'FX') {
            <section class="card">
              <h2>Supporting documents</h2>
              <p class="hint">PDF, PNG or JPEG, up to 5 MB each. Documents are locked once you submit.</p>
              <ul class="docs">
                @for (doc of existingDocs(); track doc.id) {
                  <li><span>📄 {{ doc.fileName }}</span><small>{{ doc.sizeBytes / 1024 | number: '1.0-0' }} KB</small>
                    <button type="button" class="link danger" (click)="removeExisting(doc)">Remove</button></li>
                }
                @for (f of queued(); track f.name) {
                  <li><span>📎 {{ f.name }}</span><small>{{ f.size / 1024 | number: '1.0-0' }} KB · uploads when you save</small>
                    <button type="button" class="link danger" (click)="unqueue(f)">Remove</button></li>
                }
              </ul>
              <label class="btn ghost file-btn">Add files<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg" (change)="addFiles($event)" hidden /></label>
            </section>
          }

          <div class="form-actions">
            <button type="button" class="btn ghost" [disabled]="busy()" (click)="save(false)">Save draft</button>
            <button type="submit" class="btn primary" [disabled]="busy()">{{ busy() ? 'Working…' : 'Submit for approval' }}</button>
          </div>
        </form>

        <aside class="summary">
          <section class="card sticky">
            <h2>Before you submit</h2>
            @if (pv(); as p) {
              <div class="sum-block">
                <span class="sum-l">Rail</span>
                <tp-route [route]="p.route" [msg]="p.messageType" />
                <p class="sum-note">{{ p.routeReason }}</p>
              </div>
              <div class="sum-block"><span class="sum-l">Fee</span>
                <b>{{ p.feeAmount | number: '1.2-2' }} {{ p.feeCurrency }}</b><p class="sum-note">{{ p.feeBasis }}</p></div>
              @if (p.accountCurrency) {
                <div class="sum-block"><span class="sum-l">FX</span>
                  @if (p.fxRequired) {
                    <b>{{ m.currency }} → {{ p.accountCurrency }}</b>
                    <p class="sum-note">Indicative {{ p.indicativeRate | number: '1.4-6' }}.
                      {{ p.fxSource === 'PAPSS_FIRM_QUOTE' ? 'A firm PAPSS quote is taken at authorization.' : 'Capital Market prices and books the deal before release.' }}</p>
                  } @else { <span>Not needed</span> }
                </div>
                <div class="sum-block"><span class="sum-l">Debit (estimate)</span>
                  <b>{{ p.estimatedDebit | number: '1.2-2' }} {{ p.accountCurrency }}</b>
                  <p class="sum-note">Hold now: {{ p.estimatedHold | number: '1.2-2' }} {{ p.accountCurrency }} (amount{{ p.fxRequired ? ' + 2% FX buffer' : '' }} + fee). Available {{ p.availableBalance | number: '1.2-2' }}.</p></div>
              }
              @for (w of p.warnings; track w) { <p class="note warn small">{{ w }}</p> }
            } @else { <p class="hint">Fill in the account, bank, amount and currency to see the rail, fee and FX.</p> }
            <div class="chain">
              <span class="sum-l">Approval chain</span>
              <ol>
                <li>Branch maker (you)</li><li>Branch checker</li>
                @if (product() === 'FX') { <li>Capital market maker prices</li><li>Capital market checker books</li> }
                @else {
                  <li>Central ops maker</li>
                  @if (pv()?.fxRequired && pv()?.fxSource === 'CAPITAL_MARKET_DEAL') { <li>Capital market (FX deal)</li> }
                  <li>Central ops checker → {{ pv()?.route ?? 'rail' }}</li>
                }
              </ol>
            </div>
            <div class="sum-actions">
              <button type="button" class="btn primary wide" [disabled]="busy()" (click)="save(true)">{{ busy() ? 'Working…' : 'Submit for approval' }}</button>
              <button type="button" class="btn ghost wide" [disabled]="busy()" (click)="save(false)">Save draft</button>
            </div>
          </section>
        </aside>
      </div>
    }`,
})
export class RequestFormPage implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  private toast = inject(ToastService);

  readonly idParam = input<string | undefined>(undefined, { alias: 'id' });
  protected id = signal<number | null>(null);
  protected reference = signal('');
  protected product = signal<Product | null>(null);
  protected accounts = signal<Account[]>([]);
  protected banks = signal<Bank[]>([]);
  protected currencies = signal<string[]>(['USD', 'EUR', 'EGP']);
  protected papssCcys = signal<string[]>([]);
  protected pv = signal<Preview | null>(null);
  protected error = signal<string | null>(null);
  protected busy = signal(false);
  protected queued = signal<File[]>([]);
  protected existingDocs = signal<DocumentView[]>([]);
  protected returnComment = signal<string | null>(null);
  private rev = signal(0);

  protected productsForCapture = PRODUCTS_FOR_CAPTURE;
  protected productLabel = PRODUCT_LABEL;

  m: { debitAccount: string | null; counterpartyName: string; counterpartyBankBic: string | null; counterpartyAccount: string; counterpartyCountry: string; amount: number | null; currency: string } = {
    debitAccount: null, counterpartyName: '', counterpartyBankBic: null, counterpartyAccount: '', counterpartyCountry: '', amount: null, currency: 'USD',
  };
  d: Record<string, any> = {};

  protected productFields = computed(() => PRODUCT_FIELDS[this.product() ?? 'FX']);
  protected cpty = computed(() => CPTY_LABELS[this.product() ?? 'OUTWARD_TRANSFER'] ?? CPTY_LABELS['OUTWARD_TRANSFER']);
  protected creditAccounts = computed(() => {
    this.rev();
    const debit = this.accounts().find((a) => a.accountNo === this.m.debitAccount);
    return this.accounts().filter((a) => a.currency === this.m.currency && (!debit || (a.cif === debit.cif && a.accountNo !== debit.accountNo)));
  });

  private timer?: ReturnType<typeof setTimeout>;

  async ngOnInit(): Promise<void> {
    this.http.get<Account[]>('/api/reference/accounts').subscribe((a) => this.accounts.set(a));
    this.http.get<Bank[]>('/api/reference/banks').subscribe((b) => this.banks.set(b));
    this.http.get<any>('/api/reference/routing').subscribe((r) => { this.currencies.set(r.currencies); this.papssCcys.set(r.papssCurrencies); });
    const idStr = this.idParam();
    if (idStr) {
      const det = await firstValueFrom(this.http.get<RequestDetail>(`/api/requests/${idStr}`));
      this.id.set(det.request.id);
      this.reference.set(det.request.reference);
      const f = det.fields;
      this.m = {
        debitAccount: f['debitAccount'], counterpartyName: det.request.counterpartyName ?? '', counterpartyBankBic: f['counterpartyBankBic'],
        counterpartyAccount: f['counterpartyAccount'] ?? '', counterpartyCountry: f['counterpartyCountry'] ?? '', amount: det.request.amount, currency: det.request.currency,
      };
      this.d = { ...(f.details ?? {}) };
      this.existingDocs.set(det.documents);
      const ret = [...det.actions].reverse().find((a) => a.toStatus === 'RETURNED');
      if (det.request.status === 'RETURNED' && ret) this.returnComment.set(`${ret.comment} (${ret.actor})`);
      this.product.set(det.request.product);
      this.changed();
    }
  }

  choose(p: Product): void {
    this.product.set(p);
    this.d = p === 'OUTWARD_TRANSFER' ? { charges: 'SHA', purposeCode: 'GDDS' }
      : p === 'LC' ? { tenor: 'SIGHT', tolerancePct: 5, confirmation: 'Without', marginPct: 20, partialShipments: false, transhipment: true, incoterm: 'CIF' }
      : p === 'LG' ? { rules: 'URDG 758', marginPct: 10, claimDays: 30 }
      : p === 'IDC' ? { terms: 'DP' } : {};
    this.m.currency = p === 'FX' ? 'USD' : this.m.currency;
  }

  changed(): void {
    this.rev.update((v) => v + 1);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.preview(), 250);
  }

  private body() {
    return { product: this.product(), ...this.m, details: this.d };
  }

  private preview(): void {
    if (!this.m.amount || !this.m.currency) { this.pv.set(null); return; }
    this.http.post<Preview>('/api/requests/preview', this.body()).subscribe({ next: (p) => this.pv.set(p), error: () => this.pv.set(null) });
  }

  addFiles(ev: Event): void {
    const files = Array.from((ev.target as HTMLInputElement).files ?? []);
    const tooBig = files.filter((f) => f.size > 5 * 1024 * 1024);
    if (tooBig.length) this.toast.show(`${tooBig.map((f) => f.name).join(', ')} is larger than 5 MB.`, 'bad');
    this.queued.update((q) => [...q, ...files.filter((f) => f.size <= 5 * 1024 * 1024)]);
    (ev.target as HTMLInputElement).value = '';
  }

  unqueue(f: File): void { this.queued.update((q) => q.filter((x) => x !== f)); }

  async removeExisting(doc: DocumentView): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/requests/${this.id()}/documents/${doc.id}`));
    this.existingDocs.update((l) => l.filter((x) => x.id !== doc.id));
  }

  async save(submit: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      let id = this.id();
      if (id) {
        await firstValueFrom(this.http.put(`/api/requests/${id}`, this.body()));
      } else {
        const res = await firstValueFrom(this.http.post<{ id: number; reference: string }>('/api/requests', this.body()));
        id = res.id;
        this.id.set(id);
        this.reference.set(res.reference);
        this.router.navigate(['/requests', id, 'edit'], { replaceUrl: true });
      }
      for (const f of this.queued()) {
        const fd = new FormData();
        fd.append('file', f, f.name);
        const doc = await firstValueFrom(this.http.post<DocumentView>(`/api/requests/${id}/documents`, fd));
        this.existingDocs.update((l) => [...l, doc]);
        this.queued.update((q) => q.filter((x) => x !== f));
      }
      if (submit) {
        const res = await firstValueFrom(this.http.post<{ status: string }>(`/api/requests/${id}/actions`, { action: 'SUBMIT' }));
        if (res.status === 'BLOCKED') this.toast.show(`${this.reference()} was blocked by screening or the allowed bank list.`, 'bad');
        else this.toast.show(`${this.reference()} submitted. It is now with the branch checker.`);
        this.router.navigate(['/requests', id]);
      } else {
        this.toast.show(`Draft ${this.reference()} saved.`, 'info');
      }
    } catch (e) {
      this.error.set(errorText(e));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.busy.set(false);
    }
  }
}
