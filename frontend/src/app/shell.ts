import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { ROLE_LABEL } from './core/labels';
import { Role } from './core/models';
import { GtButton, GtPageShell, ShellNavItem } from './ds';

interface NavItem extends ShellNavItem { roles?: Role[]; }

const NAV: NavItem[] = [
  { path: '/', label: 'My work', icon: '◧', exact: true },
  { path: '/requests/new', label: 'New request', icon: '＋', roles: ['BRANCH_MAKER'] },
  { path: '/requests', label: 'Requests', icon: '☰', roles: ['BRANCH_MAKER', 'BRANCH_CHECKER', 'OPS_MAKER', 'OPS_CHECKER', 'CM_MAKER', 'CM_CHECKER'], exact: true },
  { path: '/inward', label: 'Inward & exceptions', icon: '⇣', roles: ['OPS_MAKER', 'OPS_CHECKER'] },
  { path: '/fx', label: 'FX desk', icon: '⇄', roles: ['CM_MAKER', 'CM_CHECKER'] },
  { path: '/fees', label: 'Fee schedule', icon: '％', roles: ['FEES_MAKER', 'FEES_CHECKER'] },
  { path: '/reference', label: 'Banks & routing', icon: '⌖' },
  { path: '/design-system', label: 'Design system', icon: '◈' },
];

@Component({
  selector: 'tp-shell',
  imports: [RouterOutlet, GtPageShell, GtButton],
  template: `
    <gt-page-shell [nav]="nav()" footNote="Demo environment · rails and core banking are simulated">
      <div shellUser class="who">
        <b>{{ auth.user()?.displayName }}</b>
        <span>{{ roles() }}@if (auth.user()?.branchCode) { · Branch {{ auth.user()?.branchCode }} } @else { · Head office }</span>
      </div>
      <button shellUser gtButton="ghost" (click)="auth.logout()">Sign out</button>
      <router-outlet />
    </gt-page-shell>`,
})
export class Shell {
  protected auth = inject(AuthService);
  protected nav = computed(() => {
    const u = this.auth.user();
    return NAV.filter((n) => !n.roles || (u && n.roles.some((r) => u.roles.includes(r))));
  });
  protected roles = computed(() => (this.auth.user()?.roles ?? []).map((r) => ROLE_LABEL[r]).join(', '));
}
