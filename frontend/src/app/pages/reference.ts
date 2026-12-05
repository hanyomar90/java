import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe, KeyValuePipe } from '@angular/common';
import { Bank } from '../core/models';

@Component({
  selector: 'tp-reference',
  imports: [DecimalPipe, KeyValuePipe],
  template: `
    <div class="page-head"><div><h1>Banks and routing</h1><p class="sub">How the portal chooses between PAPSS and SWIFT, and the banks it knows.</p></div></div>
    @if (routing(); as r) {
      <section class="card">
        <h2>Routing rules</h2>
        <ol class="rules">@for (x of r.rules; track x) { <li>{{ x }}</li> }</ol>
        <p>Currencies settled on PAPSS: @for (c of r.papssCurrencies; track c) { <span class="chip info">{{ c }}</span> }</p>
      </section>
    }
    <section class="card">
      <div class="card-head"><h2>Bank directory and allowed bank list</h2></div>
      <table class="grid">
        <thead><tr><th>Bank</th><th>BIC</th><th>Country</th><th>Region</th><th>PAPSS participant</th><th>Allowed by Compliance</th></tr></thead>
        <tbody>
          @for (b of banks(); track b.bic) {
            <tr><td>{{ b.bankName }}</td><td><code>{{ b.bic }}</code></td><td>{{ b.country }}</td><td>{{ b.region }}</td>
              <td>@if (b.papssParticipant) { <span class="chip good">Yes</span> } @else { <span class="chip muted">No</span> }</td>
              <td>@if (b.allowed) { <span class="chip good">Allowed</span> } @else { <span class="chip bad">Not allowed</span> }</td></tr>
          }
        </tbody>
      </table>
    </section>
    @if (routing(); as r) {
      <section class="card">
        <h2>Indicative rates <small>(units per 1 USD, demo values)</small></h2>
        <div class="rates">@for (e of r.ratesPerUsd | keyvalue; track e.key) { <div><b>{{ e.key }}</b><span>{{ e.value | number: '1.2-4' }}</span></div> }</div>
      </section>
    }`,
})
export class ReferencePage implements OnInit {
  private http = inject(HttpClient);
  protected banks = signal<Bank[]>([]);
  protected routing = signal<any>(null);
  ngOnInit(): void {
    this.http.get<Bank[]>('/api/reference/banks').subscribe((b) => this.banks.set(b));
    this.http.get('/api/reference/routing').subscribe((r) => this.routing.set(r));
  }
}
