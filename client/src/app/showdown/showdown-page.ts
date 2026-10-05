import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';

import { DefensePanel } from './defense-panel';
import { GameBar } from './game-bar';
import { InjuriesPanel } from './injuries-panel';
import { ProjectionTable } from './projection-table';
import { ScenarioCompare } from './scenario-compare';
import { ScenarioTabs } from './scenario-tabs';
import { ShowdownStore } from './showdown.store';
import { StacksPanel } from './stacks-panel';

@Component({
  selector: 'app-showdown-page',
  imports: [DatePipe, DefensePanel, GameBar, InjuriesPanel, ProjectionTable, ScenarioCompare, ScenarioTabs, StacksPanel],
  templateUrl: './showdown-page.html',
  styleUrl: './showdown-page.scss',
})
export class ShowdownPage implements OnInit {
  protected readonly store = inject(ShowdownStore);

  ngOnInit(): void {
    this.store.init();
  }

  protected toggleHidden(event: Event): void {
    this.store.hideInactive.set((event.target as HTMLInputElement).checked);
  }
}
