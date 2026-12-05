import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/http';
import { Bank, RequestSummary } from '../core/models';
import { ToastService } from '../core/toast.service';
import { RouteBadge, StatusChip } from '../shared/ui';

@Component({
  selector: 'tp-inward',
  imports: [FormsModule, DecimalPipe, DatePipe, RouterLink, StatusChip, RouteBadge],
  template: `
    <div class="page-head"><div><h1>Inward transfers</h1><p class="sub">Clear transfers are credited straight through. Screening hits wait here in suspense for a maker's recommendation and a checker's decision.</p></div></div>

    <section class="card">
      <div class="card-head"><h2>Exceptions</h2><span class="count">{{ exceptions().length }}</span></div>
      @if (exceptions().length === 0) { <div class="empty">No exceptions. Everything inward has been credited or returned.</div> }
      @else {
        <table class="grid">
          <thead><tr><th>Reference</th><th>Sender</th><th>Beneficiary</th><th class="num">Amount</th><th>Rail</th><th>Status</th><th>Received</th></tr></thead>
          <tbody>
            @for (r of exceptions(); track r.id) {
              <tr class="clickable" [routerLink]="['/requests', r.id]"><td><b>{{ r.reference }}</b></td><td>{{ r.counterpartyName }}<small class="block">{{ r.counterpartyBankName }}</small></td>
                <td>{{ r.customerName }}</td><td class="num">{{ r.amount | number: '1.2-2' }} {{ r.currency }}</td><td><tp-route [route]="r.route" /></td><td><tp-status [status]="r.status" /></td><td>{{ r.createdAt | date: 'd MMM, HH:mm' }}</td></tr>
            }
          </tbody>
        </table>
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>All inward</h2></div>
      <table class="grid">
        <thead><tr><th>Reference</th><th>Sender</th><th>Beneficiary</th><th class="num">Amount</th><th>Rail</th><th>Status</th><th>Received</th></tr></thead>
        <tbody>
          @for (r of all(); track r.id) {
            <tr class="clickable" [routerLink]="['/requests', r.id]"><td><b>{{ r.reference }}</b></td><td>{{ r.counterpartyName }}</td><td>{{ r.customerName || '—' }}</td>
              <td class="num">{{ r.amount | number: '1.2-2' }} {{ r.currency }}</td><td><tp-route [route]="r.route" /></td><td><tp-status [status]="r.status" /></td><td>{{ r.createdAt | date: 'd MMM, HH:mm' }}</td></tr>
          } @empty { <tr><td colspan="7" class="empty">No inward transfers yet.</td></tr> }
        </tbody>
      </table>
    </section>

    <section class="card demo">
      <h2>Simulate an inward transfer <span class="chip muted">Demo tool</span></h2>
      <p class="hint">Plays a pacs.008 arriving from the PAPSS middleware or SWIFT. A sender name containing “Sanction” triggers a screening hit; account 0010099900001 is closed.</p>
      <form class="form-grid" (ngSubmit)="simulate()">
        <label class="field"><span>Rail</span><select name="rail" [(ngModel)]="f.rail"><option value="PAPSS">PAPSS</option><option value="SWIFT">SWIFT</option></select></label>
        <label class="field"><span>Sender name</span><input name="sn" [(ngModel)]="f.senderName" /></label>
        <label class="field"><span>Sender bank</span><select name="sb" [(ngModel)]="f.senderBankBic">@for (b of banks(); track b.bic) { <option [value]="b.bic">{{ b.bankName }} · {{ b.country }}</option> }</select></label>
        <label class="field"><span>Beneficiary account</span><input name="ba" [(ngModel)]="f.beneficiaryAccount" /></label>
        <label class="field"><span>Amount</span><input name="am" type="number" [(ngModel)]="f.amount" /></label>
        <label class="field"><span>Currency</span><input name="cc" [(ngModel)]="f.currency" maxlength="3" /></label>
        <label class="field wide"><span>Remittance information</span><input name="ri" [(ngModel)]="f.remittanceInfo" /></label>
        <div class="btn-row wide"><button class="btn primary" [disabled]="busy()">Receive transfer</button></div>
      </form>
    </section>`,
})
export class InwardPage implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  protected all = signal<RequestSummary[]>([]);
  protected exceptions = signal<RequestSummary[]>([]);
  protected banks = signal<Bank[]>([]);
  protected busy = signal(false);
  f = { rail: 'PAPSS', senderName: 'Lagos Agro Ltd', senderBankBic: 'ECOCNGLA', senderCountry: '', beneficiaryAccount: '0010012345001', amount: 750000, currency: 'NGN', remittanceInfo: 'Invoice 4471' };

  ngOnInit(): void {
    this.load();
    this.http.get<Bank[]>('/api/reference/banks').subscribe((b) => this.banks.set(b));
  }

  load(): void {
    this.http.get<RequestSummary[]>('/api/requests', { params: { direction: 'INWARD' } }).subscribe((r) => {
      this.all.set(r);
      this.exceptions.set(r.filter((x) => x.status === 'EXCEPTION' || x.status === 'PENDING_OPS_CHECKER'));
    });
  }

  async simulate(): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.http.post<{ reference: string; status: string }>('/api/inward/simulate', this.f));
      const text: Record<string, string> = { CREDITED: 'credited straight through', EXCEPTION: 'parked in suspense as an exception', RETURNED_TO_SENDER: 'rejected back to the sender (account check failed)' };
      this.toast.show(`${res.reference} received and ${text[res.status] ?? res.status}.`, res.status === 'CREDITED' ? 'good' : 'info');
      this.load();
    } catch (e) { this.toast.show(errorText(e), 'bad'); } finally { this.busy.set(false); }
  }
}
