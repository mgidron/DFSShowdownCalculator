import { Routes } from '@angular/router';

import { ShowdownPage } from './showdown/showdown-page';

export const routes: Routes = [
  // No game picked: the page opens the first game of the upcoming week.
  { path: '', component: ShowdownPage, title: 'Showdown Matchup' },
  { path: 'games/:gameId', component: ShowdownPage, title: 'Showdown Matchup' },
  { path: '**', redirectTo: '' },
];
