import { DatePipe } from '@angular/common';
import { Component, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { DefensePanel } from './defense-panel';
import { GameBar } from './game-bar';
import { InjuriesPanel } from './injuries-panel';
import { kickoffTime } from './kickoff';
import { ShowdownStore } from './showdown.store';
import { StacksPanel } from './stacks-panel';

@Component({
  selector: 'app-showdown-page',
  imports: [DatePipe, DefensePanel, GameBar, InjuriesPanel, StacksPanel],
  templateUrl: './showdown-page.html',
  styleUrl: './showdown-page.scss',
})
export class ShowdownPage {
  protected readonly store = inject(ShowdownStore);
  private readonly router = inject(Router);
  protected readonly kickoff = kickoffTime;

  /** Route parameter from /games/:gameId; absent on the home route. */
  readonly gameId = input<string>();

  constructor() {
    this.store.loadWeek();
    effect(() => {
      const id = this.gameId();
      if (id) {
        this.store.selectGame(id);
        return;
      }
      // Home route: open the first game of the upcoming week once it is known.
      const first = this.store.week()?.games[0];
      if (first) void this.router.navigate(['/games', first.gameId], { replaceUrl: true });
    });
  }
}
