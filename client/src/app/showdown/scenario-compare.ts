import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import { playerKey } from './model-inputs';
import { ShowdownStore } from './showdown.store';

const MAX_ROWS = 18;

/** Projected DK points per player across every scenario — "who benefits in each game script". */
@Component({
  selector: 'app-scenario-compare',
  imports: [DecimalPipe],
  template: `
    @if (store.scenarios().length > 1) {
      <div class="panel">
        <div class="panel-head">
          <span>Scenario comparison</span>
          <span class="sub">Projected DK points · change vs Baseline</span>
        </div>
        <div class="scroll">
          <table class="tbl">
            <thead>
              <tr>
                <th>Player</th>
                @for (s of store.scenarios(); track s.id) {
                  <th class="num" [class.active]="s.id === store.activeScenarioId()">{{ s.name }}</th>
                }
              </tr>
            </thead>
            <tbody>
              <tr class="game">
                <td><b>Game total DK pts</b></td>
                @for (s of store.scenarios(); track s.id) {
                  <td class="num">{{ store.projectionsByScenario().get(s.id)?.dkTotal | number: '1.1-1' }}</td>
                }
              </tr>
              @for (r of rows(); track r.key) {
                <tr>
                  <td><b>{{ r.name }}</b> <span class="note">{{ r.team }} {{ r.position }}</span></td>
                  @for (v of r.values; track $index; let i = $index) {
                    <td class="num">
                      {{ v | number: '1.1-1' }}
                      @if (i > 0 && r.values[0] !== undefined) {
                        @let d = v - r.values[0]!;
                        @if (d >= 0.1 || d <= -0.1) {
                          <span class="d" [class.up]="d > 0">{{ d > 0 ? '+' : '' }}{{ d | number: '1.1-1' }}</span>
                        }
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
  styles: `
    .scroll {
      overflow-x: auto;
    }
    th.active {
      text-decoration: underline;
    }
    .game td {
      background: #f8f9fa;
    }
    .d {
      font-size: 10px;
      color: #b02a37;
      margin-left: 3px;
    }
    .d.up {
      color: #146c43;
    }
  `,
})
export class ScenarioCompare {
  protected readonly store = inject(ShowdownStore);

  protected readonly rows = computed(() => {
    const b = this.store.bundle();
    if (!b) return [];
    const projections = this.store.scenarios().map((s) => this.store.projectionsByScenario().get(s.id));
    const players = b.teams.flatMap((t) => t.players);
    return players
      .map((p) => {
        const key = playerKey(p);
        const values = projections.map((proj) => proj?.byKey.get(key)?.dk ?? 0);
        return { key, name: p.name, team: p.team, position: p.position, values, max: Math.max(...values) };
      })
      .filter((r) => r.max >= 1)
      .sort((a, b) => b.max - a.max)
      .slice(0, MAX_ROWS);
  });
}
