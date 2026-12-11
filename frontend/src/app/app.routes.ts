import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/landing/landing')
        .then(m => m.Landing),
  },
  {
    path: 'questionnaire',
    loadComponent: () =>
      import('./features/questionnaire/questionnaire')
        .then(m => m.Questionnaire),
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard')
        .then(m => m.Dashboard),
  },
  {
    path: '**',
    redirectTo: '',
  },
];