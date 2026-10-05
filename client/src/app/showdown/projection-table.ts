import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import type { PlayerRow } from '../api/api.models';
import type { PlayerProjection, TeamProjection } from '../projection/engine';
import { EdNumber } from './ed-number';
import { playerKey, primaryQbKey, type PlayerEditable } from './model-inputs';
import { ShowdownStore } from './showdown.store';

interface Row {
  p: PlayerRow;
  key: string;
  e: PlayerEditable;
  proj: PlayerProjection;
  isPrimaryQb: boolean;
}

interface TeamView {
  index: 0 | 1;
  team: string;
  isHome: boolean;
  plays: number;
  passPct: number;
  proj: TeamProjection;
  rows: Row[];
  hidden: number;
}

const ALWAYS_SHOWN = new Set(['K', 'DST']);

@Component({
  selector: 'app-projection-table',
  imports: [DecimalPipe, EdNumber],
  templateUrl: './projection-table.html',
  styleUrl: './projection-table.scss',
})
export class ProjectionTable {
  protected readonly store = inject(ShowdownStore);

  protected readonly teams = computed<TeamView[]>(() => {
    const b = this.store.bundle();
    const proj = this.store.projection();
    const teamInputs = this.store.teamInputs();
    if (!b || !proj || !teamInputs) return [];
    const o = this.store.overrides();
    const hide = this.store.hideInactive();

    return ([0, 1] as const).map((index) => {
      const t = b.teams[index];
      const qbKey = primaryQbKey(t, o);
      const all: Row[] = t.players.map((p) => {
        const key = playerKey(p);
        return { p, key, e: this.store.editable(p), proj: proj.byKey.get(key)!, isPrimaryQb: key === qbKey };
      });
      const shown = all.filter(
        (r) =>
          !hide ||
          ALWAYS_SHOWN.has(r.p.position) ||
          r.isPrimaryQb ||
          r.e.tgtShare > 0 ||
          r.e.carShare > 0,
      );
      return {
        index,
        team: t.team,
        isHome: t.isHome,
        plays: teamInputs[index].plays,
        passPct: teamInputs[index].passPct,
        proj: proj.teams[index],
        rows: shown,
        hidden: all.length - shown.length,
      };
    });
  });

  protected teamChanged(team: string, field: 'plays' | 'passPct'): boolean {
    return this.store.overrides().teams[team]?.[field] !== undefined;
  }

  protected changed(r: Row, field: keyof PlayerEditable): boolean {
    return this.store.isOverridden(r.p, field);
  }

  protected set(r: Row, field: keyof Omit<PlayerEditable, 'include'>, value: number): void {
    this.store.setPlayer(r.key, field, value);
  }

  protected toggle(r: Row, event: Event): void {
    this.store.setPlayer(r.key, 'include', (event.target as HTMLInputElement).checked);
  }

  /** Raw season numbers behind a blended efficiency default, e.g. "2026: 4.9 on 18 rec · 2025: 10.8 on 76 rec". */
  protected rateTitle(r: Row, kind: 'catch' | 'ypc' | 'ypr'): string {
    const s = r.p.sample;
    const season = this.store.bundle()?.meta.season ?? 0;
    const fmt = (made: number, n: number, unit: string, pct: boolean) =>
      n ? `${pct ? Math.round((made / n) * 100) + '%' : (made / n).toFixed(1)} on ${n} ${unit}` : `no ${unit}`;
    const [cur, prev] =
      kind === 'catch'
        ? [fmt(s.receptions, s.targets, 'tgt', true), fmt(s.prevReceptions, s.prevTargets, 'tgt', true)]
        : kind === 'ypc'
          ? [fmt(s.recYds, s.receptions, 'rec', false), fmt(s.prevRecYds, s.prevReceptions, 'rec', false)]
          : [fmt(s.rushYds, s.carries, 'car', false), fmt(s.prevRushYds, s.prevCarries, 'car', false)];
    return `${season}: ${cur} · ${season - 1}: ${prev}`;
  }

  /** A team's shares should add up to 100%. */
  protected isOff(sum: number): boolean {
    return Math.abs(sum - 100) > 0.5;
  }

  protected value(r: Row): number | null {
    return r.p.salary ? r.proj.dk / (r.p.salary / 1000) : null;
  }

  protected yardsTitle(r: Row): string {
    const parts = [];
    if (r.proj.passYds) parts.push(`pass ${r.proj.passYds.toFixed(0)}`);
    if (r.proj.rushYds) parts.push(`rush ${r.proj.rushYds.toFixed(0)}`);
    if (r.proj.recYds) parts.push(`rec ${r.proj.recYds.toFixed(0)}`);
    return parts.join(' · ');
  }

  protected tdTitle(r: Row): string {
    const parts = [];
    if (r.proj.passTd) parts.push(`pass ${r.proj.passTd.toFixed(2)}`);
    if (r.proj.rushTd) parts.push(`rush ${r.proj.rushTd.toFixed(2)}`);
    if (r.proj.recTd) parts.push(`rec ${r.proj.recTd.toFixed(2)}`);
    return parts.join(' · ');
  }

  protected statusClass(status: string | null): string {
    switch (status) {
      case 'Q':
      case 'Questionable':
        return 'st st-q';
      case 'D':
      case 'Doubtful':
        return 'st st-d';
      default:
        return 'st st-out';
    }
  }
}
