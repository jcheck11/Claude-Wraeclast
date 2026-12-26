import { Cards, Enemies } from '../content';
import { cardTags, getCardCost, type CardCost } from './cards';
import { BASE_CRIT } from './stats';
import {
  cardModifiers, flatStat, globalModifiers, hasFlag, increasedMult, moreMult, statTotals, supportBehavior, waystoneValue, type ModContext,
} from './modifiers';
import type { RandomFn } from './rng';
import type {
  CardEffect, CardInstance, CombatCard, CompanionState, DamageType, DotId, EffectCondition, EffectScale, EnemyMove, EnemyState,
  LockId, Modifier, PlayerCombat, RunState, StatusId, StatusInstance, SupportBehavior, Tag,
} from './types';

/* ==================================================================== */
/* Pure pipeline steps (Section 4.4)                                     */
/* ==================================================================== */

export const DAMAGE_TYPES: DamageType[] = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'];
export const WEAK_MULT = 0.75;
export const VULNERABLE_MULT = 1.5;
export const STUNNED_MULT = 1.3;
export const SLY_MORE = 30;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** Guards floor() against binary noise such as 6 * 1.1 * 10 = 65.99999. */
export const floorSafe = (v: number): number => Math.floor(v + 1e-9);

export interface RawInput {
  base: number;
  flat?: number;
  increased?: number;
  more?: readonly number[];
  /** Applied only when the hit crits. */
  critMult?: number;
  attackerWeak?: boolean;
  targetVulnerable?: boolean;
  targetStunned?: boolean;
}
/** Steps 2-6, strictly in order: Base+Flat, Increased, More, Crit, Status multipliers. */
export function computeRaw(i: RawInput): number {
  let v = i.base + (i.flat ?? 0);
  v *= increasedMult(i.increased ?? 0);
  v *= moreMult(i.more ?? []);
  v *= i.critMult ?? 1;
  if (i.attackerWeak) v *= WEAK_MULT;
  if (i.targetVulnerable) v *= VULNERABLE_MULT;
  if (i.targetStunned) v *= STUNNED_MULT;
  return Math.max(0, v);
}

/** Step 7. */
export function mitigate(raw: number, type: DamageType, armor: number, resistances: Record<DamageType, number>): number {
  if (type === 'Physical') {
    if (armor < 0) return raw * (1 + Math.min(0.5, Math.abs(armor) * 0.02));
    return raw * (1 - Math.min(0.75, armor / (armor + 5 * Math.max(1, raw))));
  }
  return raw * (1 - clamp(resistances[type], -50, 75) / 100);
}

export interface LayerResult { guardLost: number; esLost: number; hpLost: number; overkill: number }
/** Step 8 for a plain Guard -> Energy Shield -> HP stack. */
export function deductLayers(dmg: number, layers: { guard: number; energyShield: number; hp: number }): LayerResult {
  let left = Math.max(0, dmg);
  const guardLost = Math.min(layers.guard, left);
  left -= guardLost;
  const esLost = Math.min(layers.energyShield, left);
  left -= esLost;
  const hpLost = Math.min(Math.max(0, layers.hp), left);
  return { guardLost, esLost, hpLost, overkill: left - hpLost };
}

/** Step 9. */
export function ailmentGain(dmg: number, threshold: number, increased: number, more: readonly number[]): number {
  return (dmg / threshold) * 100 * increasedMult(increased) * moreMult(more);
}

export const getStatus = (list: readonly StatusInstance[], id: StatusId): number => {
  let v = 0;
  for (const s of list) if (s.id === id) v += s.value;
  return v;
};
export const hasStatus = (list: readonly StatusInstance[], id: StatusId): boolean => list.some((s) => s.id === id);
export function addStatus(list: StatusInstance[], id: StatusId, value: number, turns: number): void {
  const same = list.find((s) => s.id === id && (s.turns === -1) === (turns === -1));
  if (!same) list.push({ id, value, turns });
  else if (id === 'weak' || id === 'vulnerable' || id === 'staggered') same.turns += turns;
  else if (turns === -1) same.value += value;
  else {
    same.value += value;
    same.turns = Math.max(same.turns, turns);
  }
}

/** Reads through the *live* value so the UI, the bot and combat agree. */
export const playerArmor = (run: RunState): number => {
  const p = run.combat?.player;
  return p ? p.armor + getStatus(p.statuses, 'fortify') : 0;
};

/* ==================================================================== */
/* Card / effect resolution                                              */
/* ==================================================================== */

export type BuildupGain = Record<LockId, number>;
export interface HitStep {
  kind: 'hit';
  targetId: string;
  /** Final integer damage after mitigation (step 8 input). */
  damage: number;
  damageType: DamageType;
  components: { type: DamageType; amount: number }[];
  crit: boolean;
  critChance: number;
  evaded: boolean;
  layers: LayerResult;
  buildupAfter: BuildupGain;
  locked: LockId[];
  consumedFreeze: boolean;
  armorAfter: number;
  culled: boolean;
  kills: boolean;
  tags: Tag[];
  aftershock: number;
}
export type SelfStep =
  | { kind: 'guard' | 'es' | 'heal' | 'draw' | 'energy' | 'ammo' | 'evasion' | 'flask' | 'self_damage'; amount: number }
  | { kind: 'reload' | 'cure' }
  | { kind: 'self_status'; status: StatusId; value: number; turns: number }
  | { kind: 'companion'; action: 'heal' | 'summon' | 'empower' | 'intercept' | 'attack'; amount: number }
  | { kind: 'add_card'; cardId: string; count: number; pile: 'hand' | 'draw' | 'discard' };
export type EnemyStep =
  | { kind: 'enemy_status'; targetId: string; status: StatusId; value: number; turns: number }
  | { kind: 'enemy_dot'; targetId: string; dot: DotId; perTurn: number; turns: number }
  | { kind: 'consume_dot'; targetId: string; dot: DotId }
  | { kind: 'doom'; targetId: string; amount: number }
  | { kind: 'buildup'; targetId: string; lock: LockId; after: number; locked: boolean }
  | { kind: 'armor_break'; targetId: string; armorAfter: number };
export type ResolutionStep = HitStep | SelfStep | EnemyStep;

export interface EnemyDelta {
  damage: number;
  hits: number;
  hpAfter: number;
  guardAfter: number;
  esAfter: number;
  stunAfter: number;
  freezeAfter: number;
  electrocuteAfter: number;
  doomAfter: number;
  dotPerTurn: number;
  locks: LockId[];
  kills: boolean;
}
export interface CardResolution {
  steps: ResolutionStep[];
  enemies: Record<string, EnemyDelta>;
  guard: number;
  energyShield: number;
  critChance: number;
  /** True when random targeting makes the preview a representative sample. */
  uncertain: boolean;
}
export interface CardPreview extends CardResolution {
  cost: CardCost;
  /** Same card with every hit critting; the UI shows it as the top of the crit range. */
  critEnemies: Record<string, EnemyDelta>;
}

type CritMode = 'off' | 'force' | 'roll';

interface Scratch { enemies: EnemyState[]; player: PlayerCombat; companion: CompanionState | null; hp: number }
const cloneEnemy = (e: EnemyState): EnemyState => ({ ...e, statuses: e.statuses.map((s) => ({ ...s })), dots: e.dots.map((d) => ({ ...d })), locks: { ...e.locks }, immunity: { ...e.immunity } });
const LOCK_FIELD = { stun: 'stunBuildup', freeze: 'freezeBuildup', electrocute: 'electrocuteBuildup' } as const satisfies Record<LockId, keyof EnemyState>;
export const lockField = (lock: LockId): 'stunBuildup' | 'freezeBuildup' | 'electrocuteBuildup' => LOCK_FIELD[lock];

export interface ResolveSpec {
  effects: readonly CardEffect[];
  tags: readonly Tag[];
  /** Every modifier that applies: global + card (or global + spirit supports). */
  mods: readonly Modifier[];
  behavior: SupportBehavior;
  targetId?: string;
  baseCrit: number;
  /** Extra "More" multipliers in percent (repeat passes, Withered...). */
  extraMore: number[];
  /** Guard from triggers ignores Guard modifiers and Waystone penalties. */
  fromCard: boolean;
  firstCard: boolean;
  firstSpell: boolean;
  chaosConversion: boolean;
}
export interface ResolveMode { crit: CritMode; rand: RandomFn | null }

function conditionMet(when: EffectCondition | undefined, s: Scratch, run: RunState, spec: ResolveSpec, target: EnemyState | undefined): boolean {
  switch (when) {
    case undefined: return true;
    case 'first_card': return spec.firstCard;
    case 'has_companion': return !!s.companion && s.companion.respawnIn === 0;
    case 'has_guard': return s.player.guard > 0;
    case 'has_es': return s.player.energyShield > 0;
    case 'no_ammo': return s.player.ammo === 0;
    case 'player_low_hp': return s.hp < run.maxHp * 0.5;
    case 'target_frozen': return !!target?.locks.freeze;
    case 'target_stunned': return !!target && isStunnedForDamage(target, spec.mods);
    case 'target_electrocuted': return !!target?.locks.electrocute;
    case 'target_low_hp': return !!target && target.hp < target.maxHp * 0.5;
    case 'target_full_hp': return !!target && target.hp >= target.maxHp;
    case 'target_bleeding': return !!target?.dots.some((d) => d.id === 'bleed');
    case 'target_poisoned': return !!target?.dots.some((d) => d.id === 'poison');
    case 'target_ignited': return !!target?.dots.some((d) => d.id === 'ignite');
    case 'target_vulnerable': return !!target && hasStatus(target.statuses, 'vulnerable');
    case 'target_doomed': return !!target && target.doom > 0;
    case 'target_broken': return !!target && target.armor < 0;
  }
}

/** Heavy Stunned, or above 75% Stun with Earthshaker's Crushing Impacts. */
export const isStunnedForDamage = (e: EnemyState, mods: readonly Modifier[]): boolean =>
  e.locks.stun || (e.stunBuildup > 75 && hasFlag(mods, 'crushingImpacts'));

export const dotTotal = (e: { dots: { id: DotId; perTurn: number; turns: number }[] }, id: DotId): number =>
  e.dots.filter((d) => d.id === id).reduce((s, d) => s + d.perTurn * d.turns, 0);

function scaleValue(scale: EffectScale | undefined, s: Scratch, run: RunState, target: EnemyState | undefined): number {
  if (!scale) return 0;
  const c = run.combat;
  const value = ((): number => {
    switch (scale.per) {
      case 'player_guard': return s.player.guard;
      case 'player_es': return s.player.energyShield;
      case 'player_armor': return playerArmor(run);
      case 'player_missing_hp': return Math.max(0, run.maxHp - s.hp);
      case 'cards_played': return c?.cardsPlayedThisTurn ?? 0;
      case 'ammo': return s.player.ammo;
      case 'companion_hp': return s.companion && s.companion.respawnIn === 0 ? s.companion.hp : 0;
      case 'evasion': return s.player.evasionCharges;
      case 'exhausted': return c?.exhaustPile.length ?? 0;
      case 'hand_size': return c?.hand.length ?? 0;
      case 'target_doom': return target?.doom ?? 0;
      case 'target_bleed': return target ? dotTotal(target, 'bleed') : 0;
      case 'target_poison': return target ? dotTotal(target, 'poison') : 0;
      case 'target_ignite': return target ? dotTotal(target, 'ignite') : 0;
    }
  })();
  return value * scale.factor;
}

const ELEMENTS: readonly DamageType[] = ['Fire', 'Cold', 'Lightning'];
const withDamageTag = (tags: readonly Tag[], type: DamageType): Tag[] => [...tags.filter((t) => !DAMAGE_TYPES.includes(t as DamageType)), type];

function splitConversion(type: DamageType, spec: ResolveSpec): { type: DamageType; share: number }[] {
  const from: DamageType = spec.chaosConversion ? 'Chaos' : type;
  const toFire = spec.fromCard ? clamp(flatStat(spec.mods, 'convertToFire'), 0, 100) / 100 : 0;
  if (from === 'Fire' || toFire === 0) return [{ type: from, share: 1 }];
  return [{ type: from, share: 1 - toFire }, { type: 'Fire' as const, share: toFire }].filter((c) => c.share > 0);
}

/** Buildup multipliers for one ailment, shared by hits and flat buildup effects. */
function buildupMods(mods: readonly Modifier[], lock: LockId, ctx: ModContext, player: PlayerCombat): { increased: number; more: number[] } {
  const own = statTotals(mods, `${lock}Buildup`, ctx);
  const all = statTotals(mods, 'allBuildup', ctx);
  return { increased: own.increased + all.increased + getStatus(player.statuses, 'focus'), more: [...own.more, ...all.more] };
}

/** Adds buildup to a scratch enemy; returns true when the lock triggers. */
function addBuildup(e: EnemyState, lock: LockId, amount: number): boolean {
  if (e.immunity[lock] > 0 || e.locks[lock] || amount <= 0) return false;
  const field = lockField(lock);
  e[field] += amount;
  if (e[field] < 100 - 1e-9) return false;
  e[field] = 0;
  e.locks[lock] = true;
  return true;
}

function resolveHit(run: RunState, s: Scratch, target: EnemyState, base: number, type: DamageType, spec: ResolveSpec, mode: ResolveMode, extraMore: readonly number[], isAoe: boolean): HitStep {
  const weaponSet = run.combat!.activeWeaponSet;
  const isAttack = spec.tags.includes('Attack');
  const resolute = hasFlag(spec.mods, 'resoluteTechnique');
  const ctxFor = (t: DamageType): ModContext => ({ tags: withDamageTag(spec.tags, t), weaponSet, firstCard: spec.firstCard, target });

  // Step 5 chance: resolved first so one roll covers every component of the hit.
  const critCtx = ctxFor(type);
  const critChance = resolute ? 0 : clamp(spec.baseCrit + flatStat(spec.mods, 'critChance', critCtx), 0, 100);
  const crit = critChance > 0 && (mode.crit === 'force' || (mode.crit === 'roll' && !!mode.rand && mode.rand() * 100 < critChance));
  const critMult = 1.5 + flatStat(spec.mods, 'critMult', critCtx) / 100;

  const step: HitStep = {
    kind: 'hit', targetId: target.id, damage: 0, damageType: type, components: [], crit, critChance, evaded: false,
    layers: { guardLost: 0, esLost: 0, hpLost: 0, overkill: 0 },
    buildupAfter: { stun: target.stunBuildup, freeze: target.freezeBuildup, electrocute: target.electrocuteBuildup },
    locked: [], consumedFreeze: false, armorAfter: target.armor, culled: false, kills: false, tags: [...spec.tags], aftershock: 0,
  };

  if (target.evasion > 0 && !isAoe && !(resolute && isAttack)) {
    target.evasion -= 1;
    step.evaded = true;
    return step;
  }

  const more = [...spec.extraMore, ...extraMore];
  if (spec.fromCard) {
    if (spec.firstCard && spec.tags.includes('Sly')) more.push(SLY_MORE);
    if (spec.firstCard && (target.hp >= target.maxHp || target.tier === 'boss')) more.push(flatStat(spec.mods, 'judgeJury'));
    if (spec.firstSpell) more.push(flatStat(spec.mods, 'firstSpellMore'));
  }
  if (spec.behavior.consumeFreezeMore && target.locks.freeze) {
    more.push(spec.behavior.consumeFreezeMore);
    step.consumedFreeze = true;
  }
  const p = s.player.statuses;
  const stunned = isStunnedForDamage(target, spec.mods);

  let total = 0;
  for (const part of splitConversion(type, spec)) {
    if (spec.behavior.physicalOnly && part.type !== 'Physical') continue;
    const ctx = ctxFor(part.type);
    const t = statTotals(spec.mods, 'damage', ctx); // Step 1
    const elemental = ELEMENTS.includes(part.type) ? statTotals(spec.mods, 'elementalDamage', ctx) : null;
    const raw = computeRaw({
      base,
      flat: t.flat + getStatus(p, 'might'),
      increased: t.increased + (elemental?.increased ?? 0) + getStatus(p, 'fury'),
      more: [...t.more, ...(elemental?.more ?? []), ...more],
      critMult: crit ? critMult : 1,
      attackerWeak: hasStatus(p, 'weak'),
      targetVulnerable: hasStatus(target.statuses, 'vulnerable'),
      targetStunned: stunned,
    }) * part.share;
    const final = mitigate(raw, part.type, target.armor, target.resistances);
    step.components.push({ type: part.type, amount: final });
    total += final;
  }
  if (step.consumedFreeze) target.locks.freeze = false;

  const damage = floorSafe(total);
  step.damage = damage;
  if (step.components.length > 0) step.damageType = [...step.components].sort((a, b) => b.amount - a.amount)[0].type;
  step.layers = deductLayers(damage, target);
  target.guard -= step.layers.guardLost;
  target.energyShield -= step.layers.esLost;
  target.hp -= step.layers.hpLost;

  // Step 9. Physical hits and Slams build Stun, Cold builds Freeze, Lightning builds Electrocute.
  const slamHit = spec.tags.includes('Slam');
  const gains: [LockId, number][] = [
    ['stun', slamHit ? damage : floorSafe(step.components.filter((c) => c.type === 'Physical').reduce((a, c) => a + c.amount, 0))],
    ['freeze', step.consumedFreeze ? 0 : floorSafe(step.components.filter((c) => c.type === 'Cold').reduce((a, c) => a + c.amount, 0))],
    ['electrocute', floorSafe(step.components.filter((c) => c.type === 'Lightning').reduce((a, c) => a + c.amount, 0))],
  ];
  for (const [lock, amount] of gains) {
    if (amount <= 0) continue;
    const b = buildupMods(spec.mods, lock, { ...critCtx, tags: spec.tags }, s.player);
    if (addBuildup(target, lock, ailmentGain(amount, target.ailmentThreshold, b.increased, b.more))) step.locked.push(lock);
  }

  // Anvil's Weight: applied after the hit so the preview matches multi-hit cards exactly.
  const shred = flatStat(spec.mods, 'armorShred');
  if (shred > 0) target.armor = Math.max(Math.min(target.armor, -20), target.armor - shred);
  step.armorAfter = target.armor;
  step.buildupAfter = { stun: target.stunBuildup, freeze: target.freezeBuildup, electrocute: target.electrocuteBuildup };

  if (target.hp > 0 && spec.fromCard) {
    const tough = target.tier !== 'standard';
    const cull = Math.max(
      (target.tier === 'boss' ? spec.behavior.cullBoss : spec.behavior.cullNormal) ?? 0,
      flatStat(spec.mods, tough ? 'cullTough' : 'cullNormal', critCtx),
    );
    if (cull > 0 && target.hp < (target.maxHp * cull) / 100) {
      step.culled = true;
      target.hp = 0;
    }
  }
  step.kills = target.hp <= 0;
  return step;
}

/**
 * The single source of truth for what a list of effects does. It evolves a scratch copy of the combat and
 * returns ordered steps. combat.ts commits exactly these steps; previews read the same ones.
 */
export function resolveEffects(run: RunState, spec: ResolveSpec, mode: ResolveMode, scratch: Scratch = makeScratch(run)): CardResolution {
  const s = scratch;
  const steps: ResolutionStep[] = [];
  const weaponSet = run.combat!.activeWeaponSet;
  let uncertain = false;
  let critChance = 0;
  let guardFlatUsed = false;
  const living = (): EnemyState[] => s.enemies.filter((e) => e.hp > 0);
  const primary = (): EnemyState | undefined => living().find((e) => e.id === spec.targetId) ?? living()[0];
  const randomEnemy = (exclude?: string): EnemyState | undefined => {
    const pool = living().filter((e) => e.id !== exclude);
    if (pool.length > 1) uncertain = true;
    return pool.length === 0 ? undefined : pool[mode.rand ? Math.floor(mode.rand() * pool.length) : 0];
  };
  const extraTurns = spec.behavior.extraTurns ?? 0;
  const hit = (target: EnemyState, base: number, type: DamageType, more: number[], aoe: boolean, sp: ResolveSpec = spec): HitStep => {
    const step = resolveHit(run, s, target, base, type, sp, mode, more, aoe);
    critChance = Math.max(critChance, step.critChance);
    steps.push(step);
    return step;
  };

  for (const e of spec.effects) {
    const to = e.to ?? 'target';
    const targetsFor = (): EnemyState[] => {
      if (to === 'all' || (to === 'target' && spec.behavior.aoePct)) return living();
      if (to === 'random') return [randomEnemy()].filter((x): x is EnemyState => !!x);
      return [primary()].filter((x): x is EnemyState => !!x);
    };
    switch (e.kind) {
      case 'damage': {
        for (let h = 0; h < (e.hits ?? 1); h++) {
          const list = targetsFor();
          const aoe = list.length > 1 || to === 'all' || (to === 'target' && !!spec.behavior.aoePct);
          const forked: { target: EnemyState; more: number[] }[] = list.map((target) => ({ target, more: to === 'target' && spec.behavior.aoePct ? [spec.behavior.aoePct - 100] : [] }));
          if (spec.behavior.forkPct && to !== 'all' && forked[0]) {
            forked[0].more.push(spec.behavior.forkPct - 100);
            const second = randomEnemy(forked[0].target.id);
            if (second) forked.push({ target: second, more: [spec.behavior.forkPct - 100] });
          }
          for (const { target, more } of forked) {
            if (target.hp <= 0 || !conditionMet(e.when, s, run, spec, target)) continue;
            const bonus = e.bonus && conditionMet(e.bonus.when, s, run, spec, target) ? [e.bonus.more] : [];
            const base = e.amount + scaleValue(e.scale, s, run, target);
            hit(target, base, e.type, [...more, ...bonus], aoe);
            if (spec.behavior.chainPct && to !== 'all') {
              const next = randomEnemy(target.id);
              if (next) hit(next, base, e.type, [...more, spec.behavior.chainPct - 100], false);
            }
          }
        }
        break;
      }
      case 'dot': {
        for (const target of targetsFor()) {
          if (!conditionMet(e.when, s, run, spec, target)) continue;
          const tags = withDamageTag(spec.tags, e.dot === 'ignite' ? 'Fire' : e.dot === 'bleed' ? 'Physical' : 'Chaos');
          const t = statTotals(spec.mods, `${e.dot}Damage`, { tags, weaponSet, firstCard: spec.firstCard, target });
          const perTurn = Math.max(1, floorSafe((e.amount + t.flat) * increasedMult(t.increased) * moreMult(t.more)));
          target.dots.push({ id: e.dot, perTurn, turns: e.turns + extraTurns });
          steps.push({ kind: 'enemy_dot', targetId: target.id, dot: e.dot, perTurn, turns: e.turns + extraTurns });
        }
        break;
      }
      case 'consume_dot': {
        for (const target of targetsFor()) {
          target.dots = target.dots.filter((d) => d.id !== e.dot);
          steps.push({ kind: 'consume_dot', targetId: target.id, dot: e.dot });
        }
        break;
      }
      case 'doom': {
        for (const target of targetsFor()) {
          if (!conditionMet(e.when, s, run, spec, target)) continue;
          const t = statTotals(spec.mods, 'doom', { tags: spec.tags, weaponSet, firstCard: spec.firstCard, target });
          const amount = Math.max(1, floorSafe((e.amount + t.flat) * increasedMult(t.increased) * moreMult([...t.more, ...spec.extraMore])));
          target.doom += amount;
          steps.push({ kind: 'doom', targetId: target.id, amount });
        }
        break;
      }
      case 'status': {
        const turns = e.turns === -1 ? -1 : e.turns + extraTurns;
        if (to === 'self') {
          if (!conditionMet(e.when, s, run, spec, primary())) break;
          s.player.statuses = s.player.statuses.map((x) => ({ ...x }));
          addStatus(s.player.statuses, e.status, e.value, turns);
          steps.push({ kind: 'self_status', status: e.status, value: e.value, turns });
          break;
        }
        for (const target of targetsFor()) {
          if (!conditionMet(e.when, s, run, spec, target)) continue;
          addStatus(target.statuses, e.status, e.value, turns);
          steps.push({ kind: 'enemy_status', targetId: target.id, status: e.status, value: e.value, turns });
        }
        break;
      }
      case 'buildup': {
        for (const target of targetsFor()) {
          if (!conditionMet(e.when, s, run, spec, target)) continue;
          const b = buildupMods(spec.mods, e.lock, { tags: spec.tags, weaponSet, firstCard: spec.firstCard, target }, s.player);
          // Flat buildup ignores Ailment Threshold, so Bosses take half of it.
          const amount = e.amount * increasedMult(b.increased) * moreMult([...b.more, ...spec.extraMore]) * (target.tier === 'boss' ? 0.5 : 1);
          const locked = addBuildup(target, e.lock, amount);
          steps.push({ kind: 'buildup', targetId: target.id, lock: e.lock, after: target[lockField(e.lock)], locked });
        }
        break;
      }
      case 'armor_break': {
        for (const target of targetsFor()) {
          target.armor = Math.max(Math.min(target.armor, -20), target.armor - e.amount);
          steps.push({ kind: 'armor_break', targetId: target.id, armorAfter: target.armor });
        }
        break;
      }
      case 'companion': {
        const c = s.companion;
        if (e.action === 'attack') {
          const active = c && c.respawnIn === 0;
          const base = (active ? c.damage + c.bonusDamage : 2) + e.amount;
          for (const target of targetsFor()) hit(target, base, active ? c.damageType : 'Physical', [], false);
          if (active) steps.push({ kind: 'companion', action: 'attack', amount: base });
        } else {
          steps.push({ kind: 'companion', action: e.action, amount: e.amount });
        }
        break;
      }
      case 'aftershock': {
        for (const st of steps) if (st.kind === 'hit') st.aftershock += (st.damage * e.pct) / 100;
        break;
      }
      case 'guard': {
        if (!conditionMet(e.when, s, run, spec, primary())) break;
        const base = e.amount + scaleValue(e.scale, s, run, primary());
        const amount = spec.fromCard ? cardGuard(run, base, spec, weaponSet, !guardFlatUsed) : floorSafe(base);
        guardFlatUsed = true;
        s.player.guard += amount;
        steps.push({ kind: 'guard', amount });
        break;
      }
      case 'es': {
        if (!conditionMet(e.when, s, run, spec, primary())) break;
        const t = statTotals(spec.fromCard ? spec.mods : [], 'esGain', { tags: spec.tags, weaponSet });
        const amount = floorSafe((e.amount + scaleValue(e.scale, s, run, primary()) + t.flat) * increasedMult(t.increased) * moreMult([...t.more, ...spec.extraMore]));
        s.player.energyShield = Math.min(s.player.maxEnergyShield, s.player.energyShield + amount);
        steps.push({ kind: 'es', amount });
        break;
      }
      case 'self_damage': {
        steps.push({ kind: 'self_damage', amount: e.amount });
        break;
      }
      case 'heal': case 'draw': case 'energy': case 'ammo': case 'evasion': case 'flask': {
        if (!conditionMet(e.when, s, run, spec, primary())) break;
        if (e.kind === 'evasion') s.player.evasionCharges += e.amount;
        if (e.kind === 'ammo') s.player.ammo = Math.min(s.player.maxAmmo, s.player.ammo + e.amount);
        steps.push({ kind: e.kind, amount: e.amount });
        break;
      }
      case 'reload': case 'cure': {
        if (e.kind === 'reload') s.player.ammo = s.player.maxAmmo;
        steps.push({ kind: e.kind });
        break;
      }
      case 'add_card': {
        steps.push({ kind: 'add_card', cardId: e.cardId, count: e.count, pile: e.pile });
        break;
      }
    }
  }

  // Ancestral Aftershock and friends apply to the whole card.
  const aftershockPct = flatStat(spec.mods, 'aftershockPct', { tags: spec.tags, weaponSet });
  if (spec.fromCard && aftershockPct > 0) for (const st of steps) if (st.kind === 'hit') st.aftershock += (st.damage * aftershockPct) / 100;

  return { steps, ...summarize(run, s, steps), critChance, uncertain };
}

function cardGuard(run: RunState, base: number, spec: ResolveSpec, weaponSet: 1 | 2, useFlat: boolean): number {
  const t = statTotals(spec.mods, 'guard', { tags: spec.tags, weaponSet, firstCard: spec.firstCard });
  const less = waystoneValue(run, 'lessGuard');
  return Math.max(0, floorSafe((base + (useFlat ? t.flat : 0)) * increasedMult(t.increased) * moreMult([...t.more, -less, ...spec.extraMore])));
}

export function makeScratch(run: RunState): Scratch {
  const c = run.combat!;
  return { enemies: c.enemies.map(cloneEnemy), player: { ...c.player }, companion: c.companion ? { ...c.companion } : null, hp: run.hp };
}

function summarize(run: RunState, s: Scratch, steps: readonly ResolutionStep[]): Pick<CardResolution, 'enemies' | 'guard' | 'energyShield'> {
  const enemies: Record<string, EnemyDelta> = {};
  let guard = 0;
  let energyShield = 0;
  for (const st of steps) {
    if (st.kind === 'guard') guard += st.amount;
    else if (st.kind === 'es') energyShield += st.amount;
    else if ('targetId' in st && !enemies[st.targetId]) {
      const e = s.enemies.find((x) => x.id === st.targetId)!;
      const before = run.combat!.enemies.find((x) => x.id === st.targetId)!;
      enemies[st.targetId] = {
        damage: 0, hits: 0, hpAfter: Math.max(0, e.hp), guardAfter: e.guard, esAfter: e.energyShield,
        stunAfter: e.locks.stun && !before.locks.stun ? 100 : e.stunBuildup,
        freezeAfter: e.locks.freeze && !before.locks.freeze ? 100 : e.freezeBuildup,
        electrocuteAfter: e.locks.electrocute && !before.locks.electrocute ? 100 : e.electrocuteBuildup,
        doomAfter: e.doom, dotPerTurn: e.dots.reduce((a, d) => a + d.perTurn, 0), locks: [], kills: e.hp <= 0,
      };
    }
    if (st.kind === 'hit') {
      const d = enemies[st.targetId];
      d.damage += st.damage;
      d.hits += 1;
      d.locks.push(...st.locked);
    } else if (st.kind === 'buildup' && st.locked) enemies[st.targetId].locks.push(st.lock);
  }
  return { enemies, guard, energyShield };
}

/** Builds the resolve spec for a card; pass 1 is a Multistrike repeat. */
export function cardSpec(run: RunState, card: CardInstance | CombatCard, targetId: string | undefined, pass = 0, globals: readonly Modifier[] = globalModifiers(run, run.combat!.activeWeaponSet), auto = false): ResolveSpec {
  const def = Cards.get(card.defId);
  const combat = run.combat!;
  const tags = cardTags(card);
  const own = cardModifiers(card);
  const behavior = supportBehavior(card.socketedSupportIds);
  const extraMore: number[] = [];
  if (pass > 0) extraMore.push((behavior.repeatPct ?? 100) - 100);
  if ('afflictions' in card && card.afflictions.includes('withered')) extraMore.push(-25);
  const effects: CardEffect[] = [...def.effects];
  const firstTime = !('playsThisCombat' in card) || card.playsThisCombat === 0;
  if (pass === 0) {
    const flat = (stat: string): number => flatStat(own, stat, { tags, weaponSet: combat.activeWeaponSet });
    const push = (stat: string, make: (n: number) => CardEffect): void => {
      const n = flat(stat);
      if (n > 0) effects.push(make(n));
    };
    push('onPlayHeal', (n) => ({ kind: 'heal', amount: n }));
    push('onPlayEs', (n) => ({ kind: 'es', amount: n }));
    push('onPlayFlask', (n) => ({ kind: 'flask', amount: n }));
    push('onPlayDoom', (n) => ({ kind: 'doom', amount: n, to: def.targeting === 'all' ? 'all' : 'target' }));
    push('onPlayGuard', (n) => ({ kind: 'guard', amount: n }));
    if (firstTime) push('onPlayDrawFirst', (n) => ({ kind: 'draw', amount: n }));
    if (behavior.evasionOnPlay) effects.push({ kind: 'evasion', amount: behavior.evasionOnPlay });
    if (behavior.companionIntercept) effects.push({ kind: 'companion', action: 'heal', amount: 0 });
    if (card.corruption?.effect === 'emp_damage') effects.push({ kind: 'self_damage', amount: 3 });
    if (card.corruption?.effect === 'emp_cost') effects.push({ kind: 'status', status: 'vulnerable', value: 1, turns: 1, to: 'self' });
  }
  return {
    effects, tags, mods: [...globals, ...own], behavior, targetId, extraMore,
    baseCrit: def.baseCrit ?? BASE_CRIT,
    fromCard: true,
    firstCard: !auto && combat.cardsPlayedThisTurn === 0,
    firstSpell: tags.includes('Spell') && combat.spellsPlayedThisTurn === 0,
    chaosConversion: card.corruption?.effect === 'mut_chaos',
  };
}

/** The modifiers a card will see once its weaponSet tag has auto-swapped the active set. */
function atCardWeaponSet(run: RunState, card: CardInstance): { run: RunState; globals: Modifier[] } {
  const set = Cards.get(card.defId).weaponSet;
  const combat = run.combat!;
  if (!set || set === combat.activeWeaponSet) return { run, globals: globalModifiers(run, combat.activeWeaponSet) };
  return { run: { ...run, combat: { ...combat, activeWeaponSet: set } }, globals: globalModifiers(run, set) };
}

/**
 * Exact preview used by hover UI and the balance bot. Crits are off for the base numbers and reported as a
 * separate range. Includes Multistrike repeats, on the same evolving scratch state.
 */
export function previewCardResolution(run: RunState, card: CardInstance | CombatCard, targetId?: string, withCrits = true): CardPreview {
  const ctx = atCardWeaponSet(run, card);
  const passes = supportBehavior(card.socketedSupportIds).repeatPct ? [0, 1] : [0];
  const runMode = (crit: CritMode): CardResolution => {
    const scratch = makeScratch(ctx.run);
    const steps: ResolutionStep[] = [];
    let critChance = 0;
    let uncertain = false;
    for (const pass of passes) {
      const r = resolveEffects(ctx.run, cardSpec(ctx.run, card, targetId, pass, ctx.globals), { crit, rand: null }, scratch);
      steps.push(...r.steps);
      critChance = Math.max(critChance, r.critChance);
      uncertain ||= r.uncertain;
    }
    return { steps, ...summarize(ctx.run, scratch, steps), critChance, uncertain };
  };
  const base = runMode('off');
  const critEnemies = withCrits && base.critChance > 0 ? runMode('force').enemies : base.enemies;
  return { ...base, cost: getCardCost(run, card, ctx.globals), critEnemies };
}

/** Flat, modifier-free damage (explosions, aftershocks, thorns). Still mitigated and layered normally. */
export function resolveFlatHit(target: EnemyState, amount: number, type: DamageType, opts: { mitigated?: boolean } = {}): { damage: number; layers: LayerResult } {
  const damage = floorSafe(opts.mitigated === false ? amount : mitigate(amount, type, target.armor, target.resistances));
  return { damage, layers: deductLayers(damage, target) };
}

/* ==================================================================== */
/* Enemy -> player                                                       */
/* ==================================================================== */

export interface EnemyHit {
  hits: number;
  /** Per-hit integer damage after armor and resistances, before Evasion and layers. */
  perHit: number;
  chaosPart: number;
  elementalPart: number;
  damageType: DamageType;
}

/** Same math for the intent badge and for the executed attack. */
export function computeEnemyHit(run: RunState, enemy: EnemyState, move: EnemyMove, mods: readonly Modifier[] = globalModifiers(run, run.combat!.activeWeaponSet)): EnemyHit {
  const p = run.combat!.player;
  const type = move.damageType ?? 'Physical';
  const more: number[] = [(enemy.damageMult - 1) * 100];
  if (enemy.hp < enemy.maxHp * 0.4) more.push(waystoneValue(run, 'enrage'));
  const enfeeble = getStatus(enemy.statuses, 'enfeeble');
  if (enfeeble > 0) more.push(-enfeeble);
  more.push(-flatStat(mods, 'enemyLessDamage'), ...statTotals(mods, 'damageTaken').more);
  const raw = computeRaw({
    base: move.damage ?? 0,
    flat: getStatus(enemy.statuses, 'might'),
    more,
    attackerWeak: hasStatus(enemy.statuses, 'weak'),
    targetVulnerable: hasStatus(p.statuses, 'vulnerable'),
  });
  const parts: { type: DamageType; raw: number }[] = [{ type, raw }];
  if (type === 'Physical') {
    for (const [stat, t] of [['extraFire', 'Fire'], ['extraCold', 'Cold'], ['extraLightning', 'Lightning']] as const) {
      const pct = waystoneValue(run, stat);
      if (pct > 0) parts.push({ type: t, raw: (raw * pct) / 100 });
    }
  }
  if (enemy.rareMods.includes('rm_frostweaver')) parts.push({ type: 'Cold', raw: raw * 0.25 });
  const shifted = flatStat(mods, 'alteredFlesh') / 100;
  if (shifted > 0) {
    for (const part of [...parts]) {
      if (part.type !== 'Cold' && part.type !== 'Lightning') continue;
      parts.push({ type: 'Fire', raw: part.raw * shifted });
      part.raw *= 1 - shifted;
    }
  }
  const armor = playerArmor(run);
  const immuneChaos = hasFlag(mods, 'chaosInoculation');
  let total = 0;
  let chaos = 0;
  let elemental = 0;
  for (const part of parts) {
    const v = part.type === 'Chaos' && immuneChaos ? 0 : mitigate(part.raw, part.type, armor, p.resistances);
    total += v;
    if (part.type === 'Chaos') chaos += v;
    else if (part.type !== 'Physical') elemental += v;
  }
  const perHit = floorSafe(total);
  return { hits: move.hits ?? 1, perHit, chaosPart: Math.min(perHit, floorSafe(chaos)), elementalPart: Math.min(perHit, floorSafe(elemental)), damageType: type };
}

export interface IntentPreview extends EnemyHit { total: number; evaded: 'none' | 'negated' | 'halved'; /** 2 when Hasted acts again this turn. */ acts: number }
/** Hasted enemies act twice on every third turn. */
const actsThisTurn = (run: RunState, e: EnemyState): number => (e.rareMods.includes('rm_hasted') && run.combat!.turn % 3 === 0 ? 2 : 1);
/** Evasion Charges left when this enemy attacks: enemies act in order and each earlier attack spends one. */
function chargesFacing(run: RunState, enemy: EnemyState): number {
  let charges = run.combat!.player.evasionCharges;
  for (const e of run.combat!.enemies) {
    if (e.id === enemy.id || charges <= 0) break;
    if (e.hp <= 0 || e.locks.stun || e.locks.freeze || e.locks.electrocute) continue;
    if (Enemies.get(e.defId).moves.find((m) => m.id === e.intentId)?.damage !== undefined) charges -= actsThisTurn(run, e);
  }
  return Math.max(0, charges);
}
/** Intent badge numbers including the Evasion Charges that will still be there when this enemy attacks. */
export function previewEnemyIntent(run: RunState, enemy: EnemyState, move: EnemyMove, mods?: readonly Modifier[]): IntentPreview | null {
  if (move.damage === undefined) return null;
  const m = mods ?? globalModifiers(run, run.combat!.activeWeaponSet);
  const hit = computeEnemyHit(run, enemy, move, m);
  const charges = chargesFacing(run, enemy);
  const evaded = charges > 0 ? evasionOutcome(move, m) : 'none';
  const perHit = evaded === 'negated' ? 0 : evaded === 'halved' ? Math.floor(hit.perHit / 2) : hit.perHit;
  const acts = actsThisTurn(run, enemy);
  const again = acts > 1 ? (charges > 1 ? perHit : hit.perHit) : 0;
  return { ...hit, perHit, total: (perHit + again) * hit.hits, evaded, acts };
}

/** One Evasion Charge negates a single hit, halves a multi-hit or Slam, and fully evades Slams with Acrobatics. */
export function evasionOutcome(move: EnemyMove, mods: readonly Modifier[]): 'negated' | 'halved' {
  if (move.kind === 'slam_aoe') return hasFlag(mods, 'acrobatics') ? 'negated' : 'halved';
  return (move.hits ?? 1) > 1 ? 'halved' : 'negated';
}
