import { Routes } from '@angular/router';

import { ShowdownPage } from './showdown/showdown-page';

export const routes: Routes = [
  { path: '', component: ShowdownPage, title: 'Showdown Calculator' },
  { path: '**', redirectTo: '' },
];
