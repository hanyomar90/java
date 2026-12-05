import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { ROLE_LABEL } from './core/labels';
import { Role } from './core/models';

interface NavItem { path: string; label: string; icon: string; roles?: Role[]; exact?: boolean; }

const NAV: NavItem[] = [
  { path: '/', label: 'My work', icon: '◧', exact: true },
  { path: '/requests/new', label: 'New request', icon: '＋', roles: ['BRANCH_MAKER'] },
  { path: '/requests', label: 'Requests', icon: '☰', roles: ['BRANCH_MAKER', 'BRANCH_CHECKER', 'OPS_MAKER', 'OPS_CHECKER', 'CM_MAKER', 'CM_CHECKER'], exact: true },
  { path: '/inward', label: 'Inward & exceptions', icon: '⇣', roles: ['OPS_MAKER', 'OPS_CHECKER'] },
  { path: '/fx', label: 'FX desk', icon: '⇄', roles: ['CM_MAKER', 'CM_CHECKER'] },
  { path: '/fees', label: 'Fee schedule', icon: '％', roles: ['FEES_MAKER', 'FEES_CHECKER'] },
  { path: '/reference', label: 'Banks & routing', icon: '⌖' },
];

@Component({
  selector: 'tp-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="layout">
      <aside class="side">
        <div class="brand"><span class="logo">TP</span><div><b>Trade Portal</b><small>LC · LG · IDC · FX · Transfers</small></div></div>
        <nav>
          @for (n of nav(); track n.path) {
            <a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!n.exact }">
              <span class="ico" aria-hidden="true">{{ n.icon }}</span>{{ n.label }}
            </a>
          }
        </nav>
        <div class="side-foot">Demo environment · rails and core banking are simulated</div>
      </aside>
      <div class="main">
        <header class="top">
          <div class="who">
            <b>{{ auth.user()?.displayName }}</b>
            <span>{{ roles() }}@if (auth.user()?.branchCode) { · Branch {{ auth.user()?.branchCode }} } @else { · Head office }</span>
          </div>
          <button class="btn ghost" (click)="auth.logout()">Sign out</button>
        </header>
        <main class="content"><router-outlet /></main>
      </div>
    </div>`,
})
export class Shell {
  protected auth = inject(AuthService);
  protected nav = computed(() => {
    const u = this.auth.user();
    return NAV.filter((n) => !n.roles || (u && n.roles.some((r) => u.roles.includes(r))));
  });
  protected roles = computed(() => (this.auth.user()?.roles ?? []).map((r) => ROLE_LABEL[r]).join(', '));
}
