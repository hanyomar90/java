import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { GtAmountInput } from './amount-input';
import { GtField } from './field';
import { GtFxTicket } from './fx-ticket';
import { ServerClock } from './clock.service';
import { ThemeService, EXAMPLE_BANK } from './theme.service';
import { LocaleService } from './locale.service';

@Component({
  imports: [FormsModule, GtField, GtAmountInput],
  template: `<gt-field label="Amount" [error]="err()"><gt-amount-input [(ngModel)]="amount" name="a" currency="USD" /></gt-field>`,
})
class AmountHost { amount: number | null = 1000; err = signal<string | null>(null); }

@Component({
  imports: [GtFxTicket],
  template: `<gt-fx-ticket reference="FX-1" customer="Nile Agro" status="Offer" [pays]="{ ccy: 'EGP', amount: 48689.8 }" [gets]="{ ccy: 'USD', amount: 1000 }" [rate]="48.6898" [validUntil]="until">
    <button ticketActions class="book">Book</button><button ticketExpired class="again">New rate</button></gt-fx-ticket>`,
})
class TicketHost { until = Date.now() + 60_000; }

describe('design-system components', () => {
  it('amount input formats when not focused, parses typing and links the error', async () => {
    const f = TestBed.createComponent(AmountHost);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const input: HTMLInputElement = f.nativeElement.querySelector('input');
    expect(input.value).toBe('1,000.00');
    input.dispatchEvent(new Event('focus'));
    input.value = '250k';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.amount).toBe(250000);
    f.componentInstance.err.set('Enter an amount');
    f.detectChanges();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain('error');
    expect(f.nativeElement.querySelector('label').getAttribute('for')).toBe(input.id);
  });

  it('ticket removes the actions when the rate expires', () => {
    const f = TestBed.createComponent(TicketHost);
    f.detectChanges();
    expect(f.nativeElement.querySelector('.book')).not.toBeNull();
    expect(f.nativeElement.textContent).toContain('USD 1,000.00');
    const clock = TestBed.inject(ServerClock);
    clock.now.set(f.componentInstance.until + 1000);
    f.detectChanges();
    f.detectChanges();
    expect(f.nativeElement.querySelector('.book')).toBeNull();
    expect(f.nativeElement.querySelector('.again')).not.toBeNull();
    expect(f.nativeElement.textContent).toContain('This rate has expired.');
  });

  it('theme writes brand tokens into CSS variables', () => {
    const theme = TestBed.inject(ThemeService);
    theme.preview(EXAMPLE_BANK);
    const css = document.documentElement.style;
    expect(css.getPropertyValue('--brand-primary')).toBe('#8A1C4A');
    expect(css.getPropertyValue('--brand-navy')).toBe('#3B0D2B');
    expect(theme.displayName()).toBe('Example Bank Trade Desk');
  });

  it('Arabic switches the document to right-to-left', () => {
    const locale = TestBed.inject(LocaleService);
    locale.set('ar');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('rtl');
    expect(TestBed.inject(ThemeService).displayName()).toContain('جو تاندم');
    locale.set('en');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('ltr');
  });
});
