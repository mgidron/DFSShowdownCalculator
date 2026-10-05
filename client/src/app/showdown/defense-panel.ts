import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';

import { ShowdownStore } from './showdown.store';

@Component({
  selector: 'app-defense-panel',
  imports: [DecimalPipe],
  template: `
    <div class="panel">
      <div class="panel-head">
        <span>Team Defense</span>
        <span class="sub">Per game, season to date · (#rank of 32, 1 = toughest) · context only, not a model input</span>
      </div>
      <div class="scroll">
        <table class="tbl">
          <thead>
            <tr>
              <th>Team</th>
              <th class="num">Sacks</th>
              <th class="num">Pressure Rate</th>
              <th class="num">Forced Fumbles</th>
              <th class="num">INT</th>
              <th class="num">Tackles</th>
              <th class="num">Pass Interference</th>
              <th class="num">Holding</th>
              <th class="num" title="EPA per pass play allowed — a free stand-in for pass-defense DVOA">EPA/Pass</th>
              <th class="num" title="EPA per rush play allowed">EPA/Rush</th>
              <th class="num">Rush Yds Allowed</th>
              <th class="num">Rec Yds Allowed</th>
              <th class="num" title="Opponent rush attempts per game (mostly game flow)">Opp Rush Att</th>
            </tr>
          </thead>
          <tbody>
            @for (d of store.bundle()?.defense ?? []; track d.team) {
              <tr>
                <td><b>{{ d.team }}</b> <span class="note">vs {{ opponent(d.team) }}</span></td>
                <td class="num">{{ d.def_sacks | number: '1.1-1' }} <span class="rk">#{{ d.def_sacks_rank }}</span></td>
                <td class="num">{{ d.pressure_rate | number: '1.1-1' }}% <span class="rk">#{{ d.pressure_rate_rank }}</span></td>
                <td class="num">{{ d.def_fumbles_forced | number: '1.1-1' }}</td>
                <td class="num">{{ d.def_interceptions | number: '1.1-1' }}</td>
                <td class="num">{{ d.tackles | number: '1.1-1' }}</td>
                <td class="num">{{ d.dpi | number: '1.1-1' }}</td>
                <td class="num">{{ d.def_holding | number: '1.1-1' }}</td>
                <td class="num">{{ d.pass_epa_allowed | number: '1.2-2' }} <span class="rk">#{{ d.pass_epa_allowed_rank }}</span></td>
                <td class="num">{{ d.rush_epa_allowed | number: '1.2-2' }} <span class="rk">#{{ d.rush_epa_allowed_rank }}</span></td>
                <td class="num">{{ d.rush_yds_allowed | number: '1.1-1' }} <span class="rk">#{{ d.rush_yds_allowed_rank }}</span></td>
                <td class="num">{{ d.rec_yds_allowed | number: '1.1-1' }} <span class="rk">#{{ d.rec_yds_allowed_rank }}</span></td>
                <td class="num">{{ d.opp_rush_att | number: '1.1-1' }}</td>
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
  `,
})
export class DefensePanel {
  protected readonly store = inject(ShowdownStore);

  protected opponent(team: string): string {
    const g = this.store.bundle()?.game;
    return g ? (g.away === team ? g.home : g.away) : '';
  }
}
