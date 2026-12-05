import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import {
  Branding, CheckItem, Column, contrast, EXAMPLE_BANK, formatAmount, GOTANDEM, GtAmountInput, GtButton, GtCard, GtCellDef,
  GtChecklist, GtChip, GtCountdown, GtDialog, GtEmptyState, GtErrorState, GtField, GtFxTicket, GtInput, GtLangSwitch, GtNote,
  GtPageShell, GtRate, GtSelect, GtStepper, GtTable, GtWaitingClock, LocaleService, SelectOption, ServerClock, ShellNavItem,
  STATUS_COLOURS, ThemeService, Tone,
} from '../ds';

interface QueueRow { ref: string; customer: string; ccy: string; amount: number; status: string; tone: Tone; since: number; }

const COLOUR_KEYS = ['navy', 'primary', 'primarySoft', 'accent', 'ground'] as const;

/** Living showcase of every design-system component, with theme and language switches. Public, no sign-in needed. */
@Component({
  selector: 'tp-design-system',
  imports: [
    FormsModule, GtAmountInput, GtButton, GtCard, GtCellDef, GtChecklist, GtChip, GtCountdown, GtDialog, GtEmptyState, GtErrorState,
    GtField, GtFxTicket, GtInput, GtLangSwitch, GtNote, GtPageShell, GtRate, GtSelect, GtStepper, GtTable, GtWaitingClock,
  ],
  styles: `
    .ds-head { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
    .ds-head h1 { margin: 0; color: var(--navy); }
    .ds-toc { display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0 20px; }
    .ds-toc button { font: inherit; font-size: 13px; font-weight: 600; border: 1px solid var(--line); background: #fff; color: var(--ink-2); border-radius: 999px; padding: 6px 12px; cursor: pointer; }
    .ds-toc button:hover { border-color: var(--primary); color: var(--primary); }
    section { scroll-margin-top: 80px; margin-bottom: 18px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; align-items: start; }
    .sw { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
    .sw div { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: #fff; font-size: 12px; }
    .sw i { display: block; height: 52px; }
    .sw span { display: block; padding: 6px 8px; }
    .sw code { font-size: 11px; }
    .stack { display: grid; gap: 14px; }
    .ds-muted { font-size: 13px; color: var(--ink-2); }
    pre { background: var(--navy); color: #e6ecf5; padding: 12px; border-radius: 10px; font-size: 12px; overflow-x: auto; direction: ltr; text-align: left; margin: 0; }
    .picker { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
    .picker label { display: grid; gap: 4px; font-size: 12px; font-weight: 600; color: var(--ink-2); }
    .picker input[type=color] { width: 100%; height: 40px; border: 1px solid var(--line); border-radius: 8px; padding: 2px; background: #fff; }
    .type-ar { font-family: var(--brand-font-arabic), sans-serif; font-size: 22px; }
    .type-lat { font-family: var(--brand-font-latin), sans-serif; font-size: 22px; }
  `,
  template: `
    <gt-page-shell [nav]="nav()" navLabel="Design system" footNote="White-label design system · GoTandem default theme">
      <div shellTop class="ds-head"><b>Design system</b><gt-chip tone="brand">{{ sourceLabel() }}</gt-chip></div>
      <ng-container shellUser>
        @if (auth.user()) { <span class="ds-muted">{{ auth.user()?.displayName }}</span> }
        @else { <a gtButton="ghost" href="/login">Sign in</a> }
      </ng-container>

      <div class="ds-head">
        <h1>{{ theme.displayName() }} components</h1>
      </div>
      <p class="ds-muted">Every component on this page reads its colours, name, logo and fonts from the theme loaded from <code>/api/branding</code>.
        Switch the theme or the language: nothing brand-specific is compiled in, and Arabic mirrors the whole layout.</p>
      <nav class="ds-toc" aria-label="Sections">
        @for (s of sections; track s.id) { <button type="button" (click)="go(s.id)">{{ s.label }}</button> }
      </nav>

      <!-- Theme -->
      <section id="theme">
        <gt-card title="Theme and tokens" subtitle="Brand tokens come from the bank's theme file. Status colours are fixed in every bank.">
          <div class="stack">
            <div class="row">
              <div class="gt-seg" role="group" aria-label="Theme">
                <button type="button" [attr.aria-pressed]="choice() === 'server'" (click)="useServer()">Server theme</button>
                <button type="button" [attr.aria-pressed]="choice() === 'example'" (click)="useExample()">Example Bank</button>
                <button type="button" [attr.aria-pressed]="choice() === 'custom'" (click)="useCustom()">Try your colours</button>
              </div>
              <gt-lang-switch />
            </div>
            @if (choice() === 'custom') {
              <div class="picker">
                @for (k of colourKeys; track k) {
                  <label>{{ k }}<input type="color" [value]="custom()[k]" (input)="setColour(k, $any($event.target).value)" /><code>{{ custom()[k] }}</code></label>
                }
              </div>
              <div class="row">
                <button gtButton="primary" [loading]="checking()" (click)="checkOnServer()">Check this theme on the server</button>
                <span class="ds-muted">The server refuses a theme with weak contrast or a primary that looks like a status colour.</span>
              </div>
              @if (theme.problems().length) {
                <gt-note tone="bad" title="A bank could not use this theme">
                  <ul>@for (p of theme.problems(); track p) {<li>{{ p }}</li>}</ul>
                </gt-note>
              } @else {
                <gt-note tone="good" title="These colours pass the readability rules.">White on primary {{ ratio('#FFFFFF', theme.brand().colors.primary) }}:1, white on navy {{ ratio('#FFFFFF', theme.brand().colors.navy) }}:1.</gt-note>
              }
              @if (serverVerdict(); as v) { <gt-note [tone]="v.accepted ? 'good' : 'bad'" [title]="v.accepted ? 'Server: accepted' : 'Server: refused'">@for (p of v.problems; track p) {<div>{{ p }}</div>}</gt-note> }
            }
            <div class="sw">
              @for (k of colourKeys; track k) {
                <div><i [style.background]="theme.brand().colors[k]"></i><span><b>--brand-{{ kebab(k) }}</b><br /><code>{{ theme.brand().colors[k] }}</code></span></div>
              }
              @for (s of statusSwatches; track s.name) {
                <div><i [style.background]="s.hex"></i><span><b>{{ s.name }}</b><br /><code>{{ s.hex }} (fixed)</code></span></div>
              }
            </div>
            <div class="cols">
              <div><p class="ds-muted">Latin: {{ theme.brand().fonts?.latin }}</p><p class="type-lat">Customer gets USD 250,000.00</p></div>
              <div><p class="ds-muted">Arabic: {{ theme.brand().fonts?.arabic }}</p><p class="type-ar" lang="ar" dir="rtl">يحصل العميل على <bdi dir="ltr">USD 250,000.00</bdi></p></div>
            </div>
            <details><summary>Theme file a bank supplies (current)</summary><pre>{{ themeJson() }}</pre></details>
          </div>
        </gt-card>
      </section>

      <!-- Buttons -->
      <section id="buttons">
        <gt-card title="Buttons" subtitle="Labels say the outcome. 44px tall for touch. Loading keeps the width and is announced as busy.">
          <div class="stack">
            <div class="row">
              <button gtButton="primary">Book at 48.6898</button>
              <button gtButton>Ask for a better rate</button>
              <button gtButton="accent">Print customer slip</button>
              <button gtButton="ghost">View history</button>
              <button gtButton="danger">Reject deal</button>
            </div>
            <div class="row">
              <button gtButton="primary" [loading]="saving()" (click)="fakeSave()">{{ saving() ? 'Approving…' : 'Approve and release (valid 10:00)' }}</button>
              <button gtButton="primary" disabled>Disabled</button>
              <button gtButton size="sm">Small</button>
              <button gtButton="primary" size="sm">Small primary</button>
            </div>
          </div>
        </gt-card>
      </section>

      <!-- Forms -->
      <section id="forms">
        <gt-card title="Form fields" subtitle="Label, hint and error are linked for screen readers. Errors say what is wrong and what to do.">
          <div class="cols">
            <gt-field label="Customer" hint="Name or CIF number" required>
              <input gtInput [(ngModel)]="form.customer" name="customer" placeholder="Nile Agro" />
            </gt-field>
            <gt-field label="Account to debit" required [error]="form.account ? null : 'Pick the account the customer pays from.'">
              <gt-select [(ngModel)]="form.account" name="account" [options]="accounts" placeholder="Choose an account" required />
            </gt-field>
            <gt-field label="Customer gets" [hint]="amountHint()" [error]="amountError()" required>
              <gt-amount-input [(ngModel)]="form.amount" name="amount" [(currency)]="form.currency" [currencies]="['USD', 'EUR', 'GBP', 'SAR', 'KWD', 'JPY']" />
            </gt-field>
            <gt-field label="Purpose of payment" hint="Shown to the checker">
              <textarea gtInput [(ngModel)]="form.purpose" name="purpose" rows="3"></textarea>
            </gt-field>
          </div>
          <p class="ds-muted">Form value: <code dir="ltr">{{ formValue() }}</code> · Try "250k", "1.5m" or Arabic digits "٢٥٠٠٠".</p>
        </gt-card>
      </section>

      <!-- Rates and clocks -->
      <section id="clocks">
        <gt-card title="Rate and clocks" subtitle="Always 1 foreign = n local, 4 decimals. Clocks run on server time and are announced at 2:00, 1:00 and 0:30 only.">
          <div class="cols">
            <div class="stack">
              <gt-rate [rate]="48.6898" foreign="USD" local="EGP" />
              <gt-rate [rate]="52.9035" foreign="EUR" local="EGP" size="lg" />
            </div>
            <div class="stack">
              <gt-countdown [validUntil]="clockUntil()" [total]="clockTotal()" (expired)="toast.show('Clock reached 0:00: actions removed.', 'warn')" />
              <div class="row">
                <button gtButton size="sm" (click)="startClock(600)">Dealer rate 10:00</button>
                <button gtButton size="sm" (click)="startClock(130)">2:10 (amber soon)</button>
                <button gtButton size="sm" (click)="startClock(35)">0:35 (red soon)</button>
              </div>
            </div>
            <div class="stack">
              <span class="ds-muted">Waiting clocks on queue rows</span>
              <div class="row">
                <gt-waiting-clock [since]="ago(60)" />
                <gt-waiting-clock [since]="ago(290)" />
                <gt-waiting-clock [since]="ago(430)" />
              </div>
            </div>
          </div>
        </gt-card>
      </section>

      <!-- Chips and stepper -->
      <section id="status">
        <gt-card title="Status chips and stepper" subtitle="Chips always carry words. Done green, current in brand primary, stopped red.">
          <div class="stack">
            <div class="row">
              <gt-chip tone="muted">Draft</gt-chip>
              <gt-chip tone="brand">Waiting for a price</gt-chip>
              <gt-chip tone="info">With branch checker</gt-chip>
              <gt-chip tone="warn">Rate expiring</gt-chip>
              <gt-chip tone="good">Booked</gt-chip>
              <gt-chip tone="bad">Rejected</gt-chip>
              <gt-chip tone="accent">Customer action</gt-chip>
            </div>
            <gt-stepper current="price" label="Ticket progress" />
            <gt-stepper current="offer" [stopped]="true" label="Stopped ticket" />
            <gt-stepper current="book" startAt="price" label="Linked ticket (starts at Price)" />
            <gt-stepper [complete]="true" label="Settled ticket" />
          </div>
        </gt-card>
      </section>

      <!-- Cards and notes -->
      <section id="cards">
        <div class="cols">
          <gt-card title="Plain card" subtitle="Subtitle explains the card">
            <button cardActions gtButton="ghost" size="sm">View all</button>
            Body content goes here.
          </gt-card>
          <gt-card title="Needs your action" [highlight]="true">The card that holds the user's next step is outlined in the brand colour.</gt-card>
          <gt-card title="Customer figures" [accent]="true">Gold edge marks what the customer sees.</gt-card>
        </div>
        <div class="stack" style="margin-top: 16px">
          <gt-note title="Rate requested.">The Capital Market desk has 10 minutes to price it.</gt-note>
          <gt-note tone="good" title="Deal FX-1042 booked.">The customer's account is debited at settlement.</gt-note>
          <gt-note tone="warn" title="Returned by the branch checker.">"Please attach the signed slip." Fix it and send it again.</gt-note>
          <gt-note tone="bad" title="Rate expired before booking.">Ask the desk for a new rate; the old one cannot be used.</gt-note>
        </div>
      </section>

      <!-- Table -->
      <section id="table">
        <gt-card title="Table" subtitle="Sortable headers, keyboard-clickable rows, amounts aligned to the end, stacked on phones.">
          <gt-table [columns]="columns" [rows]="rows" caption="FX tickets waiting" [clickable]="true" [selected]="picked()" (rowClick)="pick($event)" [trackBy]="trackRef">
            <ng-template gtCell="amount" let-r>{{ money(r.amount, r.ccy) }}</ng-template>
            <ng-template gtCell="status" let-r><gt-chip [tone]="r.tone">{{ r.status }}</gt-chip></ng-template>
            <ng-template gtCell="since" let-r><gt-waiting-clock [since]="r.since" /></ng-template>
          </gt-table>
          <h3>Empty</h3>
          <gt-table [columns]="columns" [rows]="[]" emptyTitle="No tickets waiting" emptyText="New rate requests from branches appear here." />
        </gt-card>
      </section>

      <!-- Dialog and toasts -->
      <section id="feedback">
        <gt-card title="Dialog and toasts" subtitle="A reject or return always needs a comment; it is shown at the top of the next person's screen.">
          <div class="row">
            <button gtButton="danger" (click)="rejecting.set(true)">Reject deal FX-1042…</button>
            <button gtButton (click)="toast.show('Deal FX-1042 booked at 48.6898.', 'good')">Success toast</button>
            <button gtButton (click)="toast.show('Rate request sent to the Capital Market desk.', 'info')">Info toast</button>
            <button gtButton (click)="toast.show('Only 1 minute left on this rate.', 'warn')">Warning toast</button>
            <button gtButton (click)="toast.show('The core banking system did not answer. Nothing was debited; try again.', 'bad')">Failure toast</button>
          </div>
          <gt-dialog [(open)]="rejecting" title="Reject deal FX-1042?" tone="danger" (closed)="reason = ''">
            <p>The branch is told at once and the customer's request returns to them.</p>
            <gt-field label="Why are you rejecting it?" [error]="rejectTried() && !reason.trim() ? 'Write a reason; the branch sees it first.' : null" required>
              <textarea gtInput [(ngModel)]="reason" name="reason" rows="3"></textarea>
            </gt-field>
            <ng-container dialogActions>
              <button gtButton (click)="rejecting.set(false)">Keep the deal</button>
              <button gtButton="danger" (click)="reject()">Reject and tell the branch</button>
            </ng-container>
          </gt-dialog>
        </gt-card>
      </section>

      <!-- States -->
      <section id="states">
        <div class="cols">
          <gt-card title="Empty state">
            <gt-empty-state title="You're all caught up" text="Nothing is waiting for you. New work appears here as soon as it arrives.">
              <button gtButton="primary">Start a new request</button>
            </gt-empty-state>
          </gt-card>
          <gt-card title="Error state">
            <gt-error-state title="The rates could not be loaded" message="The market data service did not answer. Your work is saved." reference="ERR-7F3A-2210" (retry)="toast.show('Trying again…', 'info')" />
          </gt-card>
        </div>
      </section>

      <!-- Checklist -->
      <section id="checklist">
        <gt-card title="Checker checklist" subtitle="Ticked lines are proved by the system; amber lines must be read before approval is offered.">
          <gt-checklist [items]="checks" (allRead)="allRead.set($event)" />
          <div class="row" style="margin-top: 14px">
            @if (allRead()) { <button gtButton="primary">Approve and send to pricing</button> }
            @else { <span class="ds-muted">Read the amber lines to approve.</span> }
            <button gtButton="danger">Return to maker…</button>
          </div>
        </gt-card>
      </section>

      <!-- FX ticket -->
      <section id="ticket">
        <gt-card title="FX ticket" subtitle="The same ticket at every role; pay leg first; at 0:00 the actions are removed, not disabled.">
          <div class="cols">
            <gt-fx-ticket reference="FX-1042 · Branch 001" customer="Nile Agro Exports" status="Offer to customer" statusTone="accent"
              [pays]="{ ccy: 'EGP', amount: 12172450 }" [gets]="{ ccy: 'USD', amount: 250000 }" [rate]="48.6898"
              [validUntil]="ticketUntil()" [total]="ticketTotal()">
              <button ticketActions gtButton="primary" (click)="toast.show('Booked at 48.6898.', 'good')">Book at 48.6898</button>
              <button ticketActions gtButton>Ask for a better rate</button>
              <button ticketExpired gtButton="primary" (click)="restartTicket(600)">Ask for a new rate</button>
            </gt-fx-ticket>
            <div class="stack">
              <p class="ds-muted">Run the ticket clock to see the colour change and the actions disappear at 0:00.</p>
              <div class="row">
                <button gtButton size="sm" (click)="restartTicket(600)">10:00</button>
                <button gtButton size="sm" (click)="restartTicket(125)">2:05</button>
                <button gtButton size="sm" (click)="restartTicket(8)">0:08</button>
              </div>
            </div>
          </div>
        </gt-card>
      </section>
    </gt-page-shell>`,
})
export class DesignSystemPage {
  protected theme = inject(ThemeService);
  protected toast = inject(ToastService);
  protected auth = inject(AuthService);
  private clock = inject(ServerClock);
  private locale = inject(LocaleService);
  private http = inject(HttpClient);

  protected readonly colourKeys = COLOUR_KEYS;
  protected readonly statusSwatches = Object.entries(STATUS_COLOURS).map(([name, hex]) => ({ name: 'Status ' + name, hex }));
  protected readonly sections = [
    { id: 'theme', label: 'Theme' }, { id: 'buttons', label: 'Buttons' }, { id: 'forms', label: 'Forms' }, { id: 'clocks', label: 'Rate and clocks' },
    { id: 'status', label: 'Chips and stepper' }, { id: 'cards', label: 'Cards and notes' }, { id: 'table', label: 'Table' },
    { id: 'feedback', label: 'Dialog and toasts' }, { id: 'states', label: 'Empty and error' }, { id: 'checklist', label: 'Checklist' }, { id: 'ticket', label: 'FX ticket' },
  ];

  protected nav = computed<ShellNavItem[]>(() => [
    ...(this.auth.user() ? [{ path: '/', label: 'Back to my work', icon: '◧', exact: true }] : [{ path: '/login', label: 'Sign in', icon: '→' }]),
    { path: '/design-system', label: 'Design system', icon: '◈' },
  ]);

  // Theme
  protected choice = signal<'server' | 'example' | 'custom'>('server');
  protected custom = signal({ ...GOTANDEM.colors });
  protected checking = signal(false);
  protected serverVerdict = signal<{ accepted: boolean; problems: string[] } | null>(null);
  protected sourceLabel = computed(() => ({ server: 'Theme from server', bundled: 'Bundled theme (server not reached)', preview: 'Preview only' })[this.theme.source()]);
  protected themeJson = computed(() => JSON.stringify({ ...this.theme.brand(), mark: (this.theme.brand().mark ?? '').slice(0, 60) }, null, 2));

  protected useServer(): void { this.choice.set('server'); this.theme.reset(); }
  protected useExample(): void { this.choice.set('example'); this.theme.preview(EXAMPLE_BANK); }
  protected useCustom(): void {
    this.choice.set('custom');
    this.serverVerdict.set(null);
    this.theme.preview(this.customBrand());
  }
  protected setColour(k: (typeof COLOUR_KEYS)[number], v: string): void {
    this.custom.update((c) => ({ ...c, [k]: v.toUpperCase() }));
    this.serverVerdict.set(null);
    this.theme.preview(this.customBrand());
  }
  private customBrand(): Branding { return { ...GOTANDEM, name: 'Your Bank Trade Portal', shortName: 'Your Bank', nameAr: 'بوابة بنكك للتجارة', shortNameAr: 'بنكك', tagline: 'Preview of your colours', colors: this.custom() }; }
  protected async checkOnServer(): Promise<void> {
    this.checking.set(true);
    try {
      this.serverVerdict.set(await firstValueFrom(this.http.post<{ accepted: boolean; problems: string[] }>('/api/branding/check', this.customBrand())));
    } catch {
      this.serverVerdict.set({ accepted: false, problems: ['The server could not be reached to check the theme.'] });
    } finally { this.checking.set(false); }
  }
  protected ratio(a: string, b: string): string { return contrast(a, b).toFixed(1); }
  protected kebab(k: string): string { return k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()); }

  protected go(id: string): void { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  // Buttons
  protected saving = signal(false);
  protected fakeSave(): void { this.saving.set(true); setTimeout(() => { this.saving.set(false); this.toast.show('Approved and released to the branch.', 'good'); }, 1600); }

  // Forms
  protected form = { customer: 'Nile Agro Exports', account: null as string | null, amount: 250000 as number | null, currency: 'USD', purpose: '' };
  protected readonly accounts: SelectOption[] = [
    { value: '0010012345001', label: 'EGP current · 0010012345001' },
    { value: '0010012345002', label: 'USD current · 0010012345002' },
    { value: '0010099900001', label: 'EGP savings · 0010099900001 (closed)', disabled: true },
  ];
  protected amountHint = computed(() => 'Up to USD 50,000.00 gets a board rate at once; above that a dealer prices it.');
  protected amountError(): string | null {
    const a = this.form.amount;
    if (a === null) return 'Enter the amount the customer gets, for example 250,000.';
    if (a <= 0) return `Enter an amount above ${this.form.currency} 0.00.`;
    if (a > 10_000_000) return `Above ${formatAmount(10_000_000, this.form.currency)} needs a treasury deal; call the desk.`;
    return null;
  }
  protected formValue(): string { return JSON.stringify({ customer: this.form.customer, account: this.form.account, amount: this.form.amount, currency: this.form.currency }); }

  // Clocks
  protected clockUntil = signal(Date.now() + 130_000);
  protected clockTotal = signal(600);
  protected startClock(s: number): void { this.clockTotal.set(s > 150 ? s : 120); this.clockUntil.set(this.clock.now() + s * 1000); }
  private readonly opened = Date.now();
  protected ago(s: number): number { return this.opened - s * 1000; }

  // Table
  protected readonly columns: Column<QueueRow>[] = [
    { key: 'ref', label: 'Ticket', sortable: true },
    { key: 'customer', label: 'Customer', sortable: true },
    { key: 'amount', label: 'Customer gets', align: 'end', sortable: true },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'since', label: 'Waiting', sortable: true, sortValue: (r) => -r.since },
  ];
  protected readonly rows: QueueRow[] = [
    { ref: 'FX-1042', customer: 'Nile Agro Exports', ccy: 'USD', amount: 250000, status: 'Waiting for a price', tone: 'brand', since: Date.now() - 200_000 },
    { ref: 'FX-1043', customer: 'Delta Textiles', ccy: 'EUR', amount: 1200000, status: 'With branch checker', tone: 'info', since: Date.now() - 330_000 },
    { ref: 'FX-1044', customer: 'Cairo Pharma', ccy: 'GBP', amount: 48000.5, status: 'Rate expiring', tone: 'warn', since: Date.now() - 410_000 },
    { ref: 'FX-1040', customer: 'Aswan Steel', ccy: 'KWD', amount: 75250.125, status: 'Booked', tone: 'good', since: Date.now() - 30_000 },
  ];
  protected picked = signal<QueueRow | null>(null);
  protected trackRef = (r: QueueRow) => r.ref;
  protected pick(r: QueueRow): void { this.picked.set(r); this.toast.show(`${r.ref} opened.`, 'info'); }
  protected money(a: number, c: string): string { return formatAmount(a, c); }

  // Dialog
  protected rejecting = signal(false);
  protected rejectTried = signal(false);
  protected reason = '';
  protected reject(): void {
    this.rejectTried.set(true);
    if (!this.reason.trim()) return;
    this.rejecting.set(false);
    this.rejectTried.set(false);
    this.toast.show('FX-1042 rejected. The branch sees your reason first.', 'info');
  }

  // Checklist
  protected allRead = signal(false);
  protected readonly checks: CheckItem[] = [
    { kind: 'system', text: 'Customer and account match the CIF', detail: 'Nile Agro Exports · CIF 100245' },
    { kind: 'system', text: 'Screening is clear', detail: 'Firco: no hits on customer or beneficiary' },
    { kind: 'system', text: 'Balance covers the EGP leg with margin' },
    { kind: 'attention', text: 'Amount is above the board-rate limit', detail: 'USD 250,000.00 goes to a dealer; the customer waits up to 10 minutes.' },
    { kind: 'attention', text: 'Purpose says "advance payment"', detail: 'Check the pro-forma invoice is attached and signed.' },
  ];

  // Ticket
  protected ticketUntil = signal(Date.now() + 125_000);
  protected ticketTotal = signal(600);
  protected restartTicket(s: number): void { this.ticketTotal.set(s > 150 ? s : 120); this.ticketUntil.set(this.clock.now() + s * 1000); }
}
