import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { Subscription } from 'rxjs';

import type { MatchupBundle, PlayerRow } from '../api/api.models';
import { ShowdownApi } from '../api/showdown-api';
import { projectGame, type GameProjection } from '../projection/engine';
import {
  PRESETS,
  buildModelInput,
  effectiveGame,
  effectivePlayer,
  effectiveTeam,
  emptyOverrides,
  playerKey,
  presetOverrides,
  primeDefaults,
  type Overrides,
  type PlayerEditable,
  type PresetId,
  type Scenario,
  type TeamEditable,
} from './model-inputs';

const STORAGE_PREFIX = 'showdown:v2:scenarios:';
/** Saves from before v2 could hold another game's scenarios (saved under the wrong game). */
const LEGACY_STORAGE_PREFIX = 'showdown:scenarios:';

interface SavedScenarios {
  gameId: string;
  scenarios: Scenario[];
}

function discardLegacySaves(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(LEGACY_STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable */
  }
}

type ShareKind = 'tgtShare' | 'carShare';

@Injectable({ providedIn: 'root' })
export class ShowdownStore {
  private readonly api = inject(ShowdownApi);

  readonly gameId = signal<string | null>(null);
  readonly bundle = signal<MatchupBundle | null>(null);
  readonly loading = signal(false);
  /** True once we know whether a Showdown file is in data/slates/. */
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly hideInactive = signal(true);

  readonly scenarios = signal<Scenario[]>([]);
  readonly activeScenarioId = signal<string>('baseline');

  readonly activeScenario = computed<Scenario | null>(
    () => this.scenarios().find((s) => s.id === this.activeScenarioId()) ?? this.scenarios().at(0) ?? null,
  );
  readonly overrides = computed<Overrides>(() => this.activeScenario()?.overrides ?? emptyOverrides());

  /** Projections for every scenario, so they can be compared side by side. */
  readonly projectionsByScenario = computed(() => {
    const b = this.bundle();
    const out = new Map<string, GameProjection>();
    if (!b) return out;
    for (const s of this.scenarios()) out.set(s.id, projectGame(buildModelInput(b, s.overrides)));
    return out;
  });

  readonly projection = computed<GameProjection | null>(() => {
    const s = this.activeScenario();
    return s ? (this.projectionsByScenario().get(s.id) ?? null) : null;
  });

  readonly gameInputs = computed(() => {
    const b = this.bundle();
    return b ? effectiveGame(b, this.overrides()) : null;
  });

  readonly teamInputs = computed(() => {
    const b = this.bundle();
    if (!b) return null;
    const o = this.overrides();
    return [effectiveTeam(b, o, 0), effectiveTeam(b, o, 1)] as const;
  });

  private matchupRequest: Subscription | null = null;

  constructor() {
    discardLegacySaves();
    // Persist scenarios per game (a per-viewer convenience; failures are harmless).
    // Keyed by the *loaded* game: `gameId` changes as soon as a new game is requested,
    // while `scenarios` still belong to the previous one until its bundle arrives.
    effect(() => {
      const id = this.bundle()?.game.gameId;
      const scenarios = this.scenarios();
      if (!id || !scenarios.length) return;
      try {
        const saved: SavedScenarios = { gameId: id, scenarios };
        localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(saved));
      } catch {
        /* storage unavailable */
      }
    });
  }

  // -------------------------------------------------------------------------
  // Loading
  // -------------------------------------------------------------------------

  /** Open the game from the newest Showdown file in data/slates/, if there is one. */
  init(): void {
    this.api.current().subscribe({
      next: ({ gameId }) => {
        this.ready.set(true);
        if (gameId) this.selectGame(gameId);
      },
      error: (err) => {
        this.ready.set(true);
        this.error.set(describe(err));
      },
    });
  }

  selectGame(gameId: string): void {
    this.gameId.set(gameId);
    this.loading.set(true);
    this.error.set(null);
    // Switching quickly: drop the previous request so a late response can't replace this game.
    this.matchupRequest?.unsubscribe();
    this.matchupRequest = this.api.matchup(gameId).subscribe({
      next: (b) => {
        primeDefaults(b);
        this.bundle.set(b);
        this.scenarios.set(this.restoreScenarios(gameId));
        this.activeScenarioId.set('baseline');
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(describe(err));
        this.loading.set(false);
      },
    });
  }

  private restoreScenarios(gameId: string): Scenario[] {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + gameId);
      const saved = raw ? (JSON.parse(raw) as SavedScenarios) : null;
      if (saved?.gameId === gameId && saved.scenarios?.[0]?.id === 'baseline') return saved.scenarios;
    } catch {
      /* ignore */
    }
    return [{ id: 'baseline', name: 'Baseline', overrides: emptyOverrides() }];
  }

  // -------------------------------------------------------------------------
  // Scenarios
  // -------------------------------------------------------------------------

  addScenario(preset: PresetId): void {
    const b = this.bundle();
    if (!b) return;
    const name = PRESETS.find((p) => p.id === preset)?.name ?? 'Scenario';
    const id = `${preset}-${Date.now().toString(36)}`;
    this.scenarios.update((list) => [...list, { id, name, overrides: presetOverrides(b, preset) }]);
    this.activeScenarioId.set(id);
  }

  duplicateScenario(): void {
    const s = this.activeScenario();
    if (!s) return;
    const id = `copy-${Date.now().toString(36)}`;
    this.scenarios.update((list) => [
      ...list,
      { id, name: `${s.name} copy`, overrides: structuredClone(s.overrides) },
    ]);
    this.activeScenarioId.set(id);
  }

  renameScenario(id: string, name: string): void {
    this.scenarios.update((list) => list.map((s) => (s.id === id ? { ...s, name: name.trim() || s.name } : s)));
  }

  removeScenario(id: string): void {
    if (id === 'baseline') return;
    this.scenarios.update((list) => list.filter((s) => s.id !== id));
    if (this.activeScenarioId() === id) this.activeScenarioId.set('baseline');
  }

  resetScenario(): void {
    this.patchOverrides(() => emptyOverrides());
  }

  // -------------------------------------------------------------------------
  // Edits (always applied to the active scenario)
  // -------------------------------------------------------------------------

  private patchOverrides(fn: (o: Overrides) => Overrides): void {
    const id = this.activeScenario()?.id;
    if (!id) return;
    this.scenarios.update((list) =>
      list.map((s) => (s.id === id ? { ...s, overrides: fn(structuredClone(s.overrides)) } : s)),
    );
  }

  setGame(field: 'total' | 'spread', value: number): void {
    if (!Number.isFinite(value)) return;
    this.patchOverrides((o) => ({ ...o, [field]: value }));
  }

  setTeam(team: string, field: keyof TeamEditable, value: number): void {
    if (!Number.isFinite(value)) return;
    this.patchOverrides((o) => {
      o.teams[team] = { ...(o.teams[team] ?? {}), [field]: value };
      return o;
    });
  }

  setPlayer<K extends keyof PlayerEditable>(key: string, field: K, value: PlayerEditable[K]): void {
    if (typeof value === 'number' && !Number.isFinite(value)) return;
    this.patchOverrides((o) => {
      o.players[key] = { ...(o.players[key] ?? {}), [field]: value };
      return o;
    });
  }

  /** Scale the active players' shares so the team sums to 100%. */
  normalizeShares(teamIndex: 0 | 1, kind: ShareKind): void {
    const b = this.bundle();
    if (!b) return;
    const o = this.overrides();
    const players = b.teams[teamIndex].players.filter((p) => effectivePlayer(p, o).include);
    const total = players.reduce((a, p) => a + effectivePlayer(p, o)[kind], 0);
    if (total <= 0) return;
    this.patchOverrides((next) => {
      for (const p of players) {
        const key = playerKey(p);
        next.players[key] = { ...(next.players[key] ?? {}), [kind]: round1((effectivePlayer(p, o)[kind] * 100) / total) };
      }
      return next;
    });
  }

  editable(p: PlayerRow): PlayerEditable {
    return effectivePlayer(p, this.overrides());
  }

  isOverridden(p: PlayerRow, field: keyof PlayerEditable): boolean {
    return this.overrides().players[playerKey(p)]?.[field] !== undefined;
  }
}

const round1 = (x: number) => Math.round(x * 10) / 10;

function describe(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { error?: string } | null;
    return body?.error ?? `${err.status} ${err.statusText}`;
  }
  return err instanceof Error ? err.message : String(err);
}
