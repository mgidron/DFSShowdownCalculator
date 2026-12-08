import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';

import type { DefenseRow } from '../api/api.models';
import { ShowdownStore } from './showdown.store';

@Component({
  selector: 'app-defense-panel',
  imports: [DecimalPipe],
  template: `
    <div class="panel">
      <div class="panel-head">
        <span>DraftKings Points Allowed, Line Pressure &amp; Sacks</span>
        <span class="sub">Per game by position, weeks {{ store.bundle()?.meta?.defense_from_week }}–{{ store.bundle()?.meta?.defense_through_week }} · pressure and sacks, last {{ store.bundle()?.meta?.window_games ?? 4 }} games · (#rank of 32, 1 = toughest)</span>
      </div>
      <div class="legend" aria-label="Color key for the offense">
        <span class="key t-good">Great matchup</span>
        <span class="key t-ok">Neutral</span>
        <span class="key t-meh">Slightly tough</span>
        <span class="key t-bad">Tough</span>
      </div>
      <div class="scroll">
        <table class="tbl">
          <thead>
            <tr>
              <th>Defense</th>
              <th class="num" title="DraftKings points this defense allows per game to opposing quarterbacks, with league rank (1 = fewest)">QB</th>
              <th class="num" title="DraftKings points this defense allows per game to opposing running backs (fullbacks included), with league rank (1 = fewest)">RB</th>
              <th class="num" title="DraftKings points this defense allows per game to opposing wide receivers, with league rank (1 = fewest)">WR</th>
              <th class="num" title="DraftKings points this defense allows per game to opposing tight ends, with league rank (1 = fewest)">TE</th>
              <th class="num" title="DraftKings points this defense allows per game to opposing kickers, with league rank (1 = fewest)">K</th>
              <th class="num" title="DraftKings points this defense allows per game to all QB, RB, WR, TE and K combined, with league rank (1 = fewest)">Total</th>
              <th class="num" title="Defensive line pressure rate: the share of opposing dropbacks on which this defense pressured the quarterback (hurry, hit or sack), with league rank (1 = most pressure)">DL Pressure%</th>
              <th class="num" title="Sacks by this defense per game, with league rank (1 = most sacks)">Sacks/G</th>
              <th class="num" title="Offensive line pressure rate allowed: the share of the opposing offense's own dropbacks on which its line allowed pressure, with league rank (1 = least allowed). This is the line this defense faces">Opp OL Pressure% Allowed</th>
            </tr>
          </thead>
          <tbody>
            @for (d of store.bundle()?.defense ?? []; track d.team) {
              <tr>
                <td><b>{{ d.team }}</b> <span class="note">vs {{ opponent(d.team) }} · {{ d.games }} G</span></td>
                <td [class]="'num ' + tier(d.qb_rank)">{{ d.qb_allowed | number: '1.1-1' }} <span class="rk">#{{ d.qb_rank }}</span></td>
                <td [class]="'num ' + tier(d.rb_rank)">{{ d.rb_allowed | number: '1.1-1' }} <span class="rk">#{{ d.rb_rank }}</span></td>
                <td [class]="'num ' + tier(d.wr_rank)">{{ d.wr_allowed | number: '1.1-1' }} <span class="rk">#{{ d.wr_rank }}</span></td>
                <td [class]="'num ' + tier(d.te_rank)">{{ d.te_allowed | number: '1.1-1' }} <span class="rk">#{{ d.te_rank }}</span></td>
                <td [class]="'num ' + tier(d.k_rank)">{{ d.k_allowed | number: '1.1-1' }} <span class="rk">#{{ d.k_rank }}</span></td>
                <td [class]="'num ' + tier(d.total_rank)">{{ d.total_allowed | number: '1.1-1' }} <span class="rk">#{{ d.total_rank }}</span></td>
                <td [class]="'num ' + tier(d.pressure_rate_rank)">
                  @if (d.pressure_rate !== null) {
                    {{ d.pressure_rate | number: '1.1-1' }}% <span class="rk">#{{ d.pressure_rate_rank }}</span>
                  } @else {
                    —
                  }
                </td>
                <td [class]="'num ' + tier(d.sacks_rank)">
                  @if (d.sacks_pg !== null && d.sacks_pg !== undefined) {
                    {{ d.sacks_pg | number: '1.1-1' }} <span class="rk">#{{ d.sacks_rank }}</span>
                  } @else {
                    —
                  }
                </td>
                <td class="num">
                  @let o = row(opponent(d.team));
                  @if (o && o.pressure_allowed !== null) {
                    {{ o.pressure_allowed | number: '1.1-1' }}% <span class="rk">{{ o.team }} #{{ o.pressure_allowed_rank }}</span>
                  } @else {
                    —
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: `
    .scroll {
      overflow-x: auto;
    }
    .rk {
      color: #6c757d;
      font-size: 10px;
    }
    /* Matchup color for the offense facing this defense, by league rank (1 = toughest). */
    .t-good {
      background: #b7e4c7;
    }
    .t-ok {
      background: #e3f5e9;
    }
    .t-meh {
      background: #fbe3e4;
    }
    .t-bad {
      background: #f5b5ba;
    }
    td.t-good,
    td.t-ok,
    td.t-meh,
    td.t-bad {
      border-left: 2px solid #fff;
    }
    .t-good .rk,
    .t-bad .rk {
      color: #343a40;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 6px 12px;
      font-size: 11px;
    }
    .key {
      padding: 1px 8px;
      border-radius: 999px;
      color: #343a40;
    }
  `,
})
export class DefensePanel {
  protected readonly store = inject(ShowdownStore);

  /**
   * Matchup tier for the offense by quarter of the league: ranks 25–32 allow the most (great),
   * 17–24 neutral, 9–16 slightly tough, 1–8 toughest.
   */
  protected tier(rank: number | null | undefined): string {
    if (rank === null || rank === undefined) return '';
    if (rank >= 25) return 't-good';
    if (rank >= 17) return 't-ok';
    if (rank >= 9) return 't-meh';
    return 't-bad';
  }

  protected row(team: string): DefenseRow | undefined {
    return this.store.bundle()?.defense.find((d) => d.team === team);
  }

  protected opponent(team: string): string {
    const g = this.store.bundle()?.game;
    return g ? (g.away === team ? g.home : g.away) : '';
  }
}
