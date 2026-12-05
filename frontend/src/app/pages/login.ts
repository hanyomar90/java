import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GtBrandLockup, GtLangSwitch } from '../ds';
import { AuthService } from '../core/auth.service';
import { errorText } from '../core/http';
import { ROLE_LABEL } from '../core/labels';
import { Role } from '../core/models';

interface DemoUser { username: string; displayName: string; roles: string; branchCode: string; }

@Component({
  selector: 'tp-login',
  imports: [FormsModule, GtBrandLockup, GtLangSwitch, RouterLink],
  template: `
    <div class="login">
      <section class="login-card card">
        <div class="login-brand"><gt-brand-lockup /><gt-lang-switch /></div>
        <p class="hint">Trade finance and cross-border payments</p>
        @if (notice()) { <p class="note warn">{{ notice() }}</p> }
        <form (ngSubmit)="signIn()" class="stack">
          <label class="field"><span>User name</span><input name="u" [(ngModel)]="username" autocomplete="username" required autofocus /></label>
          <label class="field"><span>Password</span><input name="p" type="password" [(ngModel)]="password" autocomplete="current-password" required /></label>
          <label class="field"><span>One-time code</span><input name="otp" [(ngModel)]="otp" inputmode="numeric" placeholder="6 digits from your authenticator app" /></label>
          @if (error()) { <p class="note bad" role="alert">{{ error() }}</p> }
          <button class="btn primary wide" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
          <p class="hint"><a routerLink="/design-system">See the design system</a></p>
          <p class="hint">Production sign-in uses Keycloak with LDAP and an authenticator app. In this demo any code is accepted.</p>
        </form>
      </section>
      <section class="login-users card">
        <h3>Demo users</h3>
        <p class="hint">Password for all: <code>demo</code>. Pick a user to fill in the form.</p>
        <ul class="user-list">
          @for (u of users(); track u.username) {
            <li><button type="button" class="user-pick" (click)="pick(u)">
              <b>{{ u.username }}</b><span>{{ u.displayName }}</span><small>{{ rolesOf(u) }}{{ u.branchCode ? ' · Branch ' + u.branchCode : '' }}</small>
            </button></li>
          }
        </ul>
      </section>
    </div>`,
})
export class LoginPage implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);

  username = '';
  password = '';
  otp = '';
  protected users = signal<DemoUser[]>([]);
  protected error = signal<string | null>(null);
  protected busy = signal(false);
  protected notice = signal<string | null>(null);

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'idle') this.notice.set('You were signed out after 15 minutes without activity.');
    if (reason === 'expired') this.notice.set('Your session ended. Please sign in again.');
    this.http.get<DemoUser[]>('/api/auth/demo-users').subscribe((u) => this.users.set(u));
  }

  rolesOf(u: DemoUser): string {
    return u.roles.split(',').map((r) => ROLE_LABEL[r as Role] ?? r).join(' + ');
  }

  pick(u: DemoUser): void {
    this.username = u.username;
    this.password = 'demo';
    this.otp = '123456';
    this.error.set(null);
    this.signIn();
  }

  async signIn(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login(this.username, this.password);
      this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.busy.set(false);
    }
  }
}
