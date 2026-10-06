import { Component, inject, signal } from '@angular/core';

import { PRESETS, type PresetId } from './model-inputs';
import { ShowdownStore } from './showdown.store';

@Component({
  selector: 'app-scenario-tabs',
  template: `
    <div class="tabs" role="tablist" aria-label="Game scenarios">
      <span class="lbl me-1">Scenario</span>
      @for (s of store.scenarios(); track s.id) {
        <span class="tab" [class.active]="s.id === store.activeScenarioId()">
          @if (editing() === s.id) {
            <input
              class="form-control form-control-sm rename"
              [value]="s.name"
              aria-label="Scenario name"
              (keydown.enter)="finishRename(s.id, $event)"
              (blur)="finishRename(s.id, $event)"
            />
          } @else {
            <button
              type="button"
              role="tab"
              class="tab-btn"
              [attr.aria-selected]="s.id === store.activeScenarioId()"
              (click)="store.activeScenarioId.set(s.id)"
              (dblclick)="s.id !== 'baseline' && editing.set(s.id)"
              [title]="s.id === 'baseline' ? 'Recent-game averages and Vegas lines' : 'Double-click to rename'"
            >
              {{ s.name }}
            </button>
          }
          @if (s.id !== 'baseline') {
            <button type="button" class="x" [attr.aria-label]="'Delete ' + s.name" (click)="store.removeScenario(s.id)">×</button>
          }
        </span>
      }
      <select
        class="form-select form-select-sm add"
        aria-label="Add scenario"
        (change)="add($event)"
      >
        <option value="" selected>+ Add scenario…</option>
        @for (p of presets.slice(1); track p.id) {
          <option [value]="p.id">{{ p.name }} — {{ p.description }}</option>
        }
        <option value="__dup">Duplicate current scenario</option>
      </select>
      <button type="button" class="btn btn-sm btn-outline-secondary ms-auto reset" (click)="store.resetScenario()">
        Reset {{ store.activeScenario()?.name }} to recent-game averages
      </button>
    </div>
  `,
  styles: `
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      padding: 8px 16px;
      border-bottom: 1px solid #dee2e6;
      background: #fff;
    }
    .tab {
      display: inline-flex;
      align-items: center;
      border: 1px solid #ced4da;
      border-radius: 0.25rem;
      background: #fff;
      font-size: 12px;
      font-weight: 600;
    }
    .tab.active {
      background: #495057;
      border-color: #495057;
    }
    .tab.active .tab-btn,
    .tab.active .x {
      color: #fff;
    }
    .tab-btn,
    .x {
      border: 0;
      background: none;
      padding: 3px 10px;
      color: #495057;
    }
    .x {
      padding: 3px 8px 3px 2px;
      font-size: 14px;
      line-height: 1;
    }
    .rename {
      width: 11em;
      font-size: 12px;
      padding: 1px 6px;
    }
    .add {
      width: auto;
      font-size: 12px;
      padding-top: 2px;
      padding-bottom: 2px;
    }
    .reset {
      font-size: 12px;
      padding-top: 2px;
      padding-bottom: 2px;
    }
  `,
})
export class ScenarioTabs {
  protected readonly store = inject(ShowdownStore);
  protected readonly presets = PRESETS;
  protected readonly editing = signal<string | null>(null);

  protected add(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = select.value;
    select.value = '';
    if (value === '__dup') this.store.duplicateScenario();
    else if (value) this.store.addScenario(value as PresetId);
  }

  protected finishRename(id: string, event: Event): void {
    if (this.editing() !== id) return;
    this.store.renameScenario(id, (event.target as HTMLInputElement).value);
    this.editing.set(null);
  }
}
