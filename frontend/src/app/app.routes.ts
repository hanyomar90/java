import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  { path: 'design-system', loadComponent: () => import('./pages/design-system').then((m) => m.DesignSystemPage), title: 'Design system' },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Sign in' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell').then((m) => m.Shell),
    children: [
      { path: '', loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage), title: 'My work' },
      { path: 'requests', loadComponent: () => import('./pages/request-list').then((m) => m.RequestListPage), title: 'Requests' },
      { path: 'requests/new', canActivate: [roleGuard('BRANCH_MAKER')], loadComponent: () => import('./pages/request-form').then((m) => m.RequestFormPage), title: 'New request' },
      { path: 'requests/:id/edit', canActivate: [roleGuard('BRANCH_MAKER')], loadComponent: () => import('./pages/request-form').then((m) => m.RequestFormPage), title: 'Edit request' },
      { path: 'requests/:id', loadComponent: () => import('./pages/request-detail').then((m) => m.RequestDetailPage), title: 'Request' },
      { path: 'fx', canActivate: [roleGuard('CM_MAKER', 'CM_CHECKER')], loadComponent: () => import('./pages/fx-desk').then((m) => m.FxDeskPage), title: 'FX desk' },
      { path: 'fees', canActivate: [roleGuard('FEES_MAKER', 'FEES_CHECKER')], loadComponent: () => import('./pages/fees').then((m) => m.FeesPage), title: 'Fee schedule' },
      { path: 'inward', canActivate: [roleGuard('OPS_MAKER', 'OPS_CHECKER')], loadComponent: () => import('./pages/inward').then((m) => m.InwardPage), title: 'Inward transfers' },
      { path: 'reference', loadComponent: () => import('./pages/reference').then((m) => m.ReferencePage), title: 'Banks and routing' },
    ],
  },
  { path: '**', redirectTo: '' },
];
