import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import type { HistoryRow } from '../api/api.models';
import { ShowdownStore } from './showdown.store';

const TOP_N = 5;

interface TeamGrid {
  team: string;
  isHome: boolean;
  weeks: number[];
  byWeek: Map<number, HistoryRow[]>;
}

@Component({
  selector: 'app-stacks-panel',
  imports: [DecimalPipe],
  template: `
    <div class="panel">
      <div class="panel-head">
        <span>Top Scorers</span>
        <span class="sub">Top {{ topN }} DraftKings scorers each week, by team</span>
      </div>
      @for (g of grids(); track g.team) {
        <div class="team-head">
          <span class="tm tm-{{ g.isHome ? 'h' : 'a' }}">{{ g.team }}</span>
          <span class="note">{{ g.isHome ? 'home' : 'away' }}</span>
        </div>
        <div class="scroll">
          @if (g.weeks.length) {
            <table class="tbl small">
              <thead>
                <tr>
                  <th></th>
                  @for (w of g.weeks; track w) {
                    <th>Wk {{ w }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (rank of ranks; track rank) {
                  <tr>
                    <td class="rank">#{{ rank + 1 }}</td>
                    @for (w of g.weeks; track w) {
                      @let r = g.byWeek.get(w)?.[rank];
                      <td>
                        @if (r) {
                          {{ short(r.name) }} <span class="pts">{{ r.dkPoints | number: '1.1-1' }}</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <p class="note px-2 py-1 m-0">No games played yet.</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .scroll {
      overflow-x: auto;
    }
    .team-head {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px 2px;
    }
    .scroll + .team-head {
      border-top: 1px solid #dee2e6;
      margin-top: 4px;
    }
    /* Full names and scores: the table takes its natural width and the panel scrolls sideways. */
    /*
     * Always-visible scroll bar (macOS hides the default one until you scroll), so it is clear
     * there are more weeks to the right. Chrome and Safari use these; Firefox keeps its own.
     */
    .scroll::-webkit-scrollbar {
      height: 10px;
    }
    .scroll::-webkit-scrollbar-track {
      background: #f1f3f5;
      border-top: 1px solid #dee2e6;
    }
    .scroll::-webkit-scrollbar-thumb {
      background: #adb5bd;
      border-radius: 5px;
      border: 2px solid #f1f3f5;
    }
    .scroll::-webkit-scrollbar-thumb:hover {
      background: #868e96;
    }
    .small {
      width: auto;
      min-width: 100%;
    }
    .small td,
    .small th {
      font-size: 11px;
      padding: 4px 10px;
      min-width: 130px;
    }
    /* Rank column stays in view while scrolling through the weeks. */
    .small td:first-child,
    .small th:first-child {
      position: sticky;
      left: 0;
      z-index: 1;
      min-width: 0;
      width: 34px;
      padding-right: 6px;
      box-shadow: inset -1px 0 0 #dee2e6;
    }
    .small tbody tr:nth-child(odd) > td:first-child {
      background: #fff;
    }
    .rank {
      font-weight: 600;
      color: #6c757d;
    }
    .pts {
      margin-left: 4px;
      font-weight: 600;
      color: #495057;
      font-variant-numeric: tabular-nums;
    }
    .tm {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      padding: 0 4px;
      border-radius: 2px;
    }
    .tm-a {
      background: #e9ecef;
      color: #495057;
    }
    .tm-h {
      background: #495057;
      color: #fff;
    }
  `,
})
export class StacksPanel {
  protected readonly store = inject(ShowdownStore);
  protected readonly topN = TOP_N;
  protected readonly ranks = Array.from({ length: TOP_N }, (_, i) => i);

  /** One grid per team in the matchup: away first, then the opposing (home) team. */
  protected readonly grids = computed<TeamGrid[]>(() => {
    const b = this.store.bundle();
    if (!b) return [];
    return [
      { team: b.game.away, isHome: false },
      { team: b.game.home, isHome: true },
    ].map(({ team, isHome }) => {
      const byWeek = new Map<number, HistoryRow[]>();
      for (const r of b.history) {
        if (r.team === team) byWeek.set(r.week, [...(byWeek.get(r.week) ?? []), r]);
      }
      for (const [w, rows] of byWeek) byWeek.set(w, rows.sort((x, y) => y.dkPoints - x.dkPoints).slice(0, TOP_N));
      return { team, isHome, weeks: [...byWeek.keys()].sort((x, y) => x - y), byWeek };
    });
  });

  protected short(name: string): string {
    if (name.endsWith(' DST')) return 'DST';
    const parts = name.split(' ');
    return parts.length > 1 ? `${parts[0]![0]}. ${parts.slice(1).join(' ')}` : name;
  }
}
