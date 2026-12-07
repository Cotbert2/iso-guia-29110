import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'biblioteca', data: { tab: 'catalog' }, children: [] },
  {
    path: 'evaluaciones/:assessmentId',
    data: { tab: 'evaluations', role: 'evaluator' },
    children: [],
  },
  { path: 'evaluaciones', data: { tab: 'evaluations', role: 'evaluator' }, children: [] },
  { path: 'usuarios', data: { tab: 'users', role: 'administrator' }, children: [] },
  { path: '', pathMatch: 'full', redirectTo: 'biblioteca' },
  { path: '**', redirectTo: 'biblioteca' },
];
