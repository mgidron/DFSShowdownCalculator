import { Component, inject } from '@angular/core';

import { ShowdownStore } from './showdown.store';

const BADGE: Record<string, string> = {
  Q: 'text-bg-light border',
  Questionable: 'text-bg-light border',
  D: 'text-bg-secondary',
  Doubtful: 'text-bg-secondary',
};

@Component({
  selector: 'app-injuries-panel',
  template: `
    <div class="panel">
      <div class="panel-head">
        <span>Injuries</span>
        <span class="sub">Q · Questionable &nbsp; D · Doubtful &nbsp; OUT / IR</span>
      </div>
      <div class="scroll">
        <table class="tbl">
          <thead>
            <tr><th>Player</th><th>Tm</th><th>Pos</th><th>Status</th></tr>
          </thead>
          <tbody>
            @for (i of store.bundle()?.injuries ?? []; track i.team + i.name) {
              <tr>
                <td>
                  <b>{{ i.name }}</b>
                  @if (i.injury) {
                    <span class="note"> {{ i.injury }}</span>
                  }
                </td>
                <td>{{ i.team }}</td>
                <td>{{ i.position }}</td>
                <td><span class="badge {{ badge(i.status) }}">{{ i.status }}</span></td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="note">No injury designations.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: `
    .scroll {
      max-height: 260px;
      overflow: auto;
    }
  `,
})
export class InjuriesPanel {
  protected readonly store = inject(ShowdownStore);
  protected badge(status: string): string {
    return BADGE[status] ?? 'text-bg-dark';
  }
}
