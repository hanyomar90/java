import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Sign in · Trade Portal' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell').then((m) => m.Shell),
    children: [
      { path: '', loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage), title: 'My work · Trade Portal' },
      { path: 'requests', loadComponent: () => import('./pages/request-list').then((m) => m.RequestListPage), title: 'Requests · Trade Portal' },
      { path: 'requests/new', canActivate: [roleGuard('BRANCH_MAKER')], loadComponent: () => import('./pages/request-form').then((m) => m.RequestFormPage), title: 'New request · Trade Portal' },
      { path: 'requests/:id/edit', canActivate: [roleGuard('BRANCH_MAKER')], loadComponent: () => import('./pages/request-form').then((m) => m.RequestFormPage), title: 'Edit request · Trade Portal' },
      { path: 'requests/:id', loadComponent: () => import('./pages/request-detail').then((m) => m.RequestDetailPage), title: 'Request · Trade Portal' },
      { path: 'fx', canActivate: [roleGuard('CM_MAKER', 'CM_CHECKER')], loadComponent: () => import('./pages/fx-desk').then((m) => m.FxDeskPage), title: 'FX desk · Trade Portal' },
      { path: 'fees', canActivate: [roleGuard('FEES_MAKER', 'FEES_CHECKER')], loadComponent: () => import('./pages/fees').then((m) => m.FeesPage), title: 'Fee schedule · Trade Portal' },
      { path: 'inward', canActivate: [roleGuard('OPS_MAKER', 'OPS_CHECKER')], loadComponent: () => import('./pages/inward').then((m) => m.InwardPage), title: 'Inward transfers · Trade Portal' },
      { path: 'reference', loadComponent: () => import('./pages/reference').then((m) => m.ReferencePage), title: 'Banks and routing · Trade Portal' },
    ],
  },
  { path: '**', redirectTo: '' },
];
