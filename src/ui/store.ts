import { create } from 'zustand';
import { synth, type Sfx } from '../audio/synth';
import { Ascendancies } from '../content';
import { ascendancyUnlocked, usablePoints } from '../engine/ascendancy';
import { COMPANION_ID, PLAYER_ID } from '../engine/combat';
import { applyMetaDelta, createMeta, unlockArchive } from '../engine/meta';
import { createRun, stepRun } from '../engine/run';
import { deserializeMeta, deserializeRun, exportBundle, importBundle, META_KEY, RUN_KEY, serializeMeta, serializeRun } from '../engine/save';
import type { AscendancyId, ClassId, CombatState, DamageType, GameAction, MetaDelta, MetaProfile, RunState, VisualEvent } from '../engine/types';
import { craftWaystone, draftFor, maxSelectableTier, type WaystoneCraft } from '../engine/waystone';

export type Speed = 1 | 2 | 'instant';
export type ModalId = 'tree' | 'bench' | 'deck' | 'settings' | 'archive' | null;
export interface Setup { classId: ClassId; ascendancyId: AscendancyId | null; nodes: string[]; tier: number; seed: string }
/** What a finished run changed on the profile, for the end screen. */
export interface RunResult { delta: MetaDelta; before: MetaProfile; after: MetaProfile }

const SETTINGS_KEY = 'wraeclast_spire_settings_v1';
interface Prefs { speed: Speed; setup: Setup; lastResult: RunResult | null }
const DEFAULT_SETUP: Setup = { classId: 'titan', ascendancyId: null, nodes: [], tier: 0, seed: '' };

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
let storageWarned = false;
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    if (storageWarned) return;
    storageWarned = true;
    queueMicrotask(() => useGame.getState().toast('Your browser is blocking saves. Progress will be lost when you close this tab.'));
  }
}
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(read(SETTINGS_KEY) ?? '{}') as Partial<Prefs>;
    return { speed: p.speed === 2 || p.speed === 'instant' ? p.speed : 1, setup: { ...DEFAULT_SETUP, ...p.setup }, lastResult: p.lastResult ?? null };
  } catch {
    return { speed: 1, setup: DEFAULT_SETUP, lastResult: null };
  }
}

interface GameStore {
  meta: MetaProfile;
  /** The real, saved state. */
  run: RunState | null;
  /** What the screen shows. While events play back it trails `run`, then snaps to it. */
  shown: RunState | null;
  playing: boolean;
  /** False on the title screen even when a run is saved. */
  inRun: boolean;
  modal: ModalId;
  speed: Speed;
  setup: Setup;
  lastResult: RunResult | null;
  toastText: string | null;

  dispatch: (action: GameAction) => boolean;
  startRun: () => void;
  continueRun: () => void;
  toTitle: () => void;
  leaveFinishedRun: (nextTier?: number) => void;
  setSetup: (patch: Partial<Setup>) => void;
  craftDraft: (craft: WaystoneCraft) => void;
  unlock: (id: string) => void;
  setModal: (m: ModalId) => void;
  setSpeed: (s: Speed) => void;
  toast: (text: string) => void;
  exportSave: () => string;
  importSave: (text: string) => string | null;
  resetProfile: () => void;
}

/* ------------------------------------------------------------------ */
/* Event playback                                                      */
/* ------------------------------------------------------------------ */

type Listener = (e: VisualEvent, shown: RunState) => void;
const listeners = new Set<Listener>();
/** The Combat Arena subscribes here to drive sprites and particles. */
export function onVisualEvent(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const PACE: Partial<Record<VisualEvent['type'], number>> = {
  ENEMY_ACTION: 260, DAMAGE_DEALT: 130, ENEMY_DIED: 220, COMPANION_ACTION: 180, ENEMY_PHASE: 500, EVADED: 200, AFFLICTION_APPLIED: 110, HEALED: 60, GUARD_GAINED: 50, CARD_PLAYED: 60, LOOP_CAP_REACHED: 100,
};
const paceOf = (e: VisualEvent): number => (e.type === 'AILMENT_APPLIED' ? (e.triggered ? 200 : 30) : (PACE[e.type] ?? 0));

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: VisualEvent[] = [];

const HIT_SFX: Record<DamageType, Sfx> = { Physical: 'hit_physical', Fire: 'hit_fire', Cold: 'hit_cold', Lightning: 'hit_lightning', Chaos: 'hit_chaos' };
function soundFor(e: VisualEvent): void {
  switch (e.type) {
    case 'DAMAGE_DEALT': synth.play(e.amount > 0 ? HIT_SFX[e.damageType] : 'block'); break;
    case 'GUARD_GAINED': synth.play('block'); break;
    case 'CARD_DRAWN': case 'EVADED': synth.play('card_draw'); break;
    case 'AILMENT_APPLIED': if (e.triggered) synth.play(e.ailment === 'freeze' ? 'freeze' : e.ailment === 'electrocute' ? 'hit_lightning' : e.ailment === 'doom' ? 'hit_chaos' : 'hit_physical'); break;
    case 'AFFLICTION_APPLIED': synth.play('hit_chaos'); break;
    case 'CRAFTED': synth.play(e.orb === 'jeweller' ? 'socket_click' : 'orb_craft'); break;
    case 'CORRUPTION_RESULT': synth.play('vaal_corrupt'); break;
    case 'QUEST_COMPLETE': synth.play('orb_craft'); break;
    default: break;
  }
}

/** Applies one event to the trailing view so bars move in step with the animation. */
function patchView(view: RunState, e: VisualEvent): RunState {
  const c = view.combat;
  if (!c) return view;
  const withCombat = (combat: CombatState, extra: Partial<RunState> = {}): RunState => ({ ...view, ...extra, combat });
  const enemyPatch = (id: string, f: (x: CombatState['enemies'][number]) => Partial<CombatState['enemies'][number]>): RunState =>
    withCombat({ ...c, enemies: c.enemies.map((x) => (x.id === id ? { ...x, ...f(x) } : x)) });
  switch (e.type) {
    case 'DAMAGE_DEALT': {
      if (e.targetId === PLAYER_ID) {
        const es = Math.min(c.player.energyShield, e.amount);
        return withCombat({ ...c, player: { ...c.player, guard: Math.max(0, c.player.guard - e.blocked), energyShield: c.player.energyShield - es } }, { hp: Math.max(0, view.hp - (e.amount - es)) });
      }
      if (e.targetId === COMPANION_ID) return c.companion ? withCombat({ ...c, companion: { ...c.companion, hp: Math.max(0, c.companion.hp - e.amount) } }) : view;
      return enemyPatch(e.targetId, (x) => {
        const left = e.amount - Math.min(e.blocked, e.amount);
        const es = Math.min(x.energyShield, left);
        return { guard: Math.max(0, x.guard - e.blocked), energyShield: x.energyShield - es, hp: Math.max(0, x.hp - (left - es)) };
      });
    }
    case 'HEALED': return e.targetId === PLAYER_ID ? { ...view, hp: Math.min(view.maxHp, view.hp + e.amount) } : enemyPatch(e.targetId, (x) => ({ hp: Math.min(x.maxHp, x.hp + e.amount) }));
    case 'GUARD_GAINED': return e.targetId === PLAYER_ID ? withCombat({ ...c, player: { ...c.player, guard: c.player.guard + e.amount } }) : enemyPatch(e.targetId, (x) => ({ guard: x.guard + e.amount }));
    case 'AILMENT_APPLIED':
      if (e.triggered && (e.ailment === 'stun' || e.ailment === 'freeze' || e.ailment === 'electrocute')) {
        const lock = e.ailment;
        return enemyPatch(e.targetId, (x) => ({ locks: { ...x.locks, [lock]: true } }));
      }
      return view;
    case 'ENEMY_DIED': return withCombat({ ...c, enemies: c.enemies.map((x) => (x.id === e.enemyId ? { ...x, hp: 0 } : x)) });
    default: return view;
  }
}

/** The frame playback starts from: new cards and Energy at once, old health until each hit lands. */
function openingView(before: RunState, after: RunState, action: GameAction): RunState {
  if (!before.combat) return after;
  if (!after.combat || action.type === 'END_TURN') {
    return action.type === 'END_TURN' ? { ...before, combat: { ...before.combat, hand: [] } } : before;
  }
  const p = before.combat.player;
  return {
    ...after, hp: before.hp,
    combat: { ...after.combat, enemies: before.combat.enemies, companion: before.combat.companion, player: { ...after.combat.player, guard: p.guard, energyShield: p.energyShield } },
  };
}

/** Finish playback now: used when the player acts again before the animation ends. */
function snap(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  pending = [];
  const { run, inRun } = useGame.getState();
  useGame.setState({ shown: inRun ? run : null, playing: false });
}
function playNext(): void {
  timer = null;
  const e = pending.shift();
  if (!e) return snap();
  const { shown, speed } = useGame.getState();
  if (!shown) return snap();
  soundFor(e);
  for (const fn of listeners) fn(e, shown);
  useGame.setState({ shown: patchView(shown, e) });
  const wait = paceOf(e) / (speed === 2 ? 2 : 1);
  timer = setTimeout(playNext, pending.length === 0 ? Math.max(wait, e.type === 'ENEMY_DIED' ? 380 : wait) : wait);
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

function boot(): Pick<GameStore, 'meta' | 'run' | 'toastText'> {
  let toastText: string | null = null;
  const rawMeta = read(META_KEY);
  const meta = rawMeta ? deserializeMeta(rawMeta) : null;
  if (meta && !meta.ok) {
    // Keep the unreadable original so nothing is silently destroyed.
    write(`${META_KEY}_backup`, rawMeta);
    toastText = `Your profile could not be read (${meta.error}). A copy was kept and a new profile started.`;
  }
  const rawRun = read(RUN_KEY);
  const run = rawRun ? deserializeRun(rawRun) : null;
  if (run && !run.ok) {
    write(`${RUN_KEY}_backup`, rawRun);
    toastText ??= `Your saved run could not be read (${run.error}). A copy was kept.`;
  }
  return { meta: meta?.ok ? meta.value : createMeta(), run: run?.ok ? run.value : null, toastText };
}

/** Drops choices the profile does not allow, e.g. after an import. */
export function legalSetup(meta: MetaProfile, s: Setup): Setup {
  const tier = Math.max(0, Math.min(maxSelectableTier(meta), s.tier));
  if (!ascendancyUnlocked(meta) || usablePoints(meta, s.classId, Math.max(1, tier)) === 0) return { ...s, tier, ascendancyId: null, nodes: [] };
  const asc = s.ascendancyId && Ascendancies.has(s.ascendancyId) && Ascendancies.get(s.ascendancyId).classId === s.classId ? s.ascendancyId : null;
  return { ...s, tier, ascendancyId: asc, nodes: asc ? s.nodes.filter((n) => Ascendancies.get(asc).nodes.some((d) => d.id === n)).slice(0, Math.floor(meta.classAscendancyPoints[s.classId] / 2)) : [] };
}

export const useGame = create<GameStore>()((set, get) => {
  const prefs = loadPrefs();
  const booted = boot();
  const savePrefs = (): void => {
    const { speed, setup, lastResult } = get();
    write(SETTINGS_KEY, JSON.stringify({ speed, setup, lastResult } satisfies Prefs));
  };
  const saveAll = (meta: MetaProfile, run: RunState | null): void => {
    write(META_KEY, serializeMeta(meta));
    write(RUN_KEY, run ? serializeRun(run) : null);
  };

  return {
    ...booted, shown: null, playing: false, inRun: false, modal: null, speed: prefs.speed, setup: legalSetup(booted.meta, prefs.setup), lastResult: prefs.lastResult,

    dispatch: (action) => {
      const { run, meta, speed, inRun } = get();
      if (!run || !inRun) return false;
      const result = stepRun(run, action, meta);
      if (result.state === run) return false;
      if (pending.length > 0 || timer) snap();
      const nextMeta = result.metaDelta ? applyMetaDelta(meta, result.metaDelta) : meta;
      saveAll(nextMeta, result.state);
      const ended = result.metaDelta && (result.state.phase === 'victory' || result.state.phase === 'game_over');
      set({ run: result.state, meta: nextMeta, ...(ended ? { lastResult: { delta: result.metaDelta!, before: meta, after: nextMeta } } : {}) });
      if (ended) savePrefs();
      const inCombat = run.phase === 'combat';
      if (inCombat && speed !== 'instant') {
        set({ shown: openingView(run, result.state, action), playing: true });
        pending = [...result.events];
        playNext();
      } else {
        for (const e of result.events) {
          soundFor(e);
          for (const fn of listeners) fn(e, run);
        }
        set({ shown: result.state, playing: false });
      }
      if (ended) synth.play(result.state.phase === 'victory' ? 'victory_fanfare' : 'defeat_toll');
      return true;
    },

    startRun: () => {
      // A run left behind still pays the Atlas Shards it earned.
      const { run: left, meta: profile } = get();
      const banked = left && left.phase !== 'game_over' ? stepRun(left, { type: 'CONCLUDE_RUN' }, profile).metaDelta : undefined;
      const meta = banked ? applyMetaDelta(profile, banked) : profile;
      const s = legalSetup(meta, get().setup);
      const seed = s.seed.trim() || Math.random().toString(36).slice(2, 10).toUpperCase();
      const run = createRun({ seed, classId: s.classId, ascendancyId: s.ascendancyId, ascendancyNodes: s.nodes, waystone: draftFor(meta, s.tier).config }, meta);
      const nextMeta = applyMetaDelta(meta, { classId: s.classId, shards: 0, runStarted: true });
      saveAll(nextMeta, run);
      set({ run, shown: run, meta: nextMeta, inRun: true, modal: null, lastResult: null, setup: { ...s, seed: '' } });
      savePrefs();
      synth.play('orb_craft');
    },
    continueRun: () => set((s) => (s.run ? { inRun: true, shown: s.run, modal: null } : {})),
    toTitle: () => {
      snap();
      synth.setAmbient(null);
      set({ inRun: false, shown: null, modal: null });
    },
    leaveFinishedRun: (nextTier) => {
      const { run, dispatch } = get();
      if (run && run.phase !== 'game_over') dispatch({ type: 'CONCLUDE_RUN' });
      snap();
      synth.setAmbient(null);
      const { meta } = get();
      saveAll(meta, null);
      const setup = legalSetup(meta, {
        ...get().setup, ...(run ? { classId: run.classId, ascendancyId: run.ascendancyId ?? get().setup.ascendancyId, nodes: run.ascendancyId ? run.allocatedAscendancyNodes : get().setup.nodes } : {}), tier: nextTier ?? run?.waystone.tier ?? 0,
      });
      set({ run: null, shown: null, inRun: false, modal: null, lastResult: null, setup });
      savePrefs();
    },

    setSetup: (patch) => {
      set((s) => ({ setup: legalSetup(s.meta, { ...s.setup, ...patch }) }));
      savePrefs();
    },
    craftDraft: (craft) => {
      const { meta, setup, run } = get();
      const next = craftWaystone(meta, setup.tier, craft);
      if (next === meta) return;
      synth.play(craft === 'vaal' ? 'vaal_corrupt' : 'orb_craft');
      saveAll(next, run);
      set({ meta: next });
    },
    unlock: (id) => {
      const { meta, run } = get();
      const next = unlockArchive(meta, id);
      if (next === meta) return;
      synth.play('orb_craft');
      saveAll(next, run);
      set({ meta: next });
    },
    setModal: (modal) => {
      synth.play('ui_click');
      set({ modal });
    },
    setSpeed: (speed) => {
      set({ speed });
      savePrefs();
    },
    toast: (toastText) => {
      set({ toastText });
      setTimeout(() => { if (get().toastText === toastText) set({ toastText: null }); }, 4200);
    },
    exportSave: () => exportBundle(get().meta, get().run),
    importSave: (text) => {
      const r = importBundle(text);
      if (!r.ok) return r.error;
      snap();
      saveAll(r.value.meta, r.value.run);
      set({ meta: r.value.meta, run: r.value.run, shown: null, inRun: false, modal: null, lastResult: null, setup: legalSetup(r.value.meta, { ...get().setup, classId: r.value.run?.classId ?? get().setup.classId }) });
      savePrefs();
      return null;
    },
    resetProfile: () => {
      snap();
      const meta = createMeta();
      saveAll(meta, null);
      set({ meta, run: null, shown: null, inRun: false, modal: null, lastResult: null, setup: DEFAULT_SETUP });
      savePrefs();
    },
  };
});
