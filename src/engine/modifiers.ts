import { Affixes, AscendancyNodes, Items, Passives, Relics, Spirits, Supports, WaystoneMods } from '../content';
import { HELLHOUND } from '../content/spiritSkills';
import type {
  CardInstance, CompanionDef, EnemyState, EquipmentItem, Modifier, RunState, SupportBehavior, Tag, Trigger, WaystoneStat, WeaponSet,
} from './types';

/** Facts a conditional modifier may depend on. */
export interface ModContext {
  tags: readonly Tag[];
  weaponSet: WeaponSet;
  firstCard?: boolean;
  target?: EnemyState | null;
}
export interface StatTotals { flat: number; increased: number; more: number[] }

export function modifierApplies(m: Modifier, ctx: ModContext): boolean {
  if (m.requiredTags && !m.requiredTags.every((t) => ctx.tags.includes(t))) return false;
  switch (m.condition) {
    case undefined: return true;
    case 'first_card_turn': return ctx.firstCard === true;
    case 'weapon_set_1': return ctx.weaponSet === 1;
    case 'weapon_set_2': return ctx.weaponSet === 2;
    case 'target_frozen': return ctx.target?.locks.freeze === true;
    case 'target_stunned': return ctx.target?.locks.stun === true;
    case 'target_low_hp': return !!ctx.target && ctx.target.hp < ctx.target.maxHp * 0.5;
    case 'target_full_hp': return !!ctx.target && ctx.target.hp >= ctx.target.maxHp;
  }
}

const NO_CTX: ModContext = { tags: [], weaponSet: 1 };

/** Pipeline steps 1-4: gather flat / increased / more totals for one stat. */
export function statTotals(mods: readonly Modifier[], stat: string, ctx: ModContext = NO_CTX): StatTotals {
  const out: StatTotals = { flat: 0, increased: 0, more: [] };
  for (const m of mods) {
    if (m.stat !== stat || !modifierApplies(m, ctx)) continue;
    if (m.op === 'increased') out.increased += m.value;
    else if (m.op === 'more') out.more.push(m.value);
    else out.flat += m.value;
  }
  return out;
}
export const flatStat = (mods: readonly Modifier[], stat: string, ctx: ModContext = NO_CTX): number => statTotals(mods, stat, ctx).flat;
export const hasFlag = (mods: readonly Modifier[], stat: string): boolean => mods.some((m) => m.stat === stat && m.value > 0);

export const increasedMult = (increased: number): number => Math.max(0.1, 1 + increased / 100);
export const moreMult = (more: readonly number[]): number => more.reduce((acc, v) => acc * (1 + v / 100), 1);

/** (base + flat) x increased x more. */
export function scaleStat(base: number, mods: readonly Modifier[], stat: string, ctx: ModContext = NO_CTX): number {
  const t = statTotals(mods, stat, ctx);
  return (base + t.flat) * increasedMult(t.increased) * moreMult(t.more);
}

/* ---------------- sources ---------------- */

export function activePassiveIds(run: RunState, set: WeaponSet): string[] {
  const t = run.passiveTree;
  return [...t.allocatedShared, ...(set === 1 ? t.allocatedSet1 : t.allocatedSet2)];
}

function equipped(run: RunState): EquipmentItem[] {
  return Object.values(run.equipment).filter((e): e is EquipmentItem => !!e);
}

const mod = (source: string, stat: string, op: Modifier['op'], value: number): Modifier => ({ id: `${source}:${stat}`, source, stat, op, value });

function gearCorruptionMods(item: EquipmentItem): Modifier[] {
  const s = `corruption:${item.instanceId}`;
  switch (item.corruption?.effect) {
    case 'emp_damage': return [mod(s, 'damage', 'more', 10)];
    case 'socket': return [mod(s, 'maxSpirit', 'flat', 12)];
    case 'mut_chaos': return [{ ...mod(s, 'damage', 'increased', 20), requiredTags: ['Chaos'] }, mod(s, 'resChaos', 'flat', 15)];
    case 'mut_retain': return [mod(s, 'guardRetain', 'flat', 15)];
    case 'mut_sly': return [{ ...mod(s, 'damage', 'more', 12), condition: 'first_card_turn' }];
    case 'brick_damage': return [mod(s, 'damage', 'more', -6)];
    case 'brick_exhaust': return [mod(s, 'maxHp', 'flat', -6)];
    default: return [];
  }
}

/** Step 1 (global half): Gear, Spirits, Passives for the active Weapon Set, Ascendancy nodes and Relics. */
export function globalModifiers(run: RunState, set: WeaponSet): Modifier[] {
  const out: Modifier[] = [];
  for (const item of equipped(run)) {
    out.push(...Items.get(item.defId).modifiers, ...gearCorruptionMods(item));
    for (const a of item.affixes) {
      const def = Affixes.get(a.id);
      if (def.target === 'gear') out.push(mod(`affix:${item.instanceId}:${a.id}`, def.stat, def.op, a.value));
    }
  }
  for (const s of run.spiritCards) if (s.active) out.push(...Spirits.get(s.defId).modifiers);
  const asc = run.allocatedAscendancyNodes.map((id) => AscendancyNodes.get(id));
  for (const n of asc) out.push(...n.modifiers);
  const minorBonus = 1 + flatStat(asc.flatMap((n) => n.modifiers), 'minorNodeEffect') / 100;
  for (const id of activePassiveIds(run, set)) {
    const node = Passives.get(id);
    if (node.kind === 'minor' && minorBonus !== 1) out.push(...node.modifiers.map((m) => ({ ...m, value: m.value * minorBonus })));
    else out.push(...node.modifiers);
  }
  for (const id of run.relicIds) out.push(...Relics.get(id).modifiers);
  return out;
}

export function supportModifiers(ids: readonly string[]): Modifier[] {
  return ids.flatMap((id) => Supports.get(id).modifiers);
}

/** Step 1 (card half): Card Affixes, Socketed Supports and corruption. */
export function cardModifiers(card: CardInstance): Modifier[] {
  const out = supportModifiers(card.socketedSupportIds);
  for (const a of card.affixes) {
    const def = Affixes.get(a.id);
    out.push(mod(`affix:${card.instanceId}:${a.id}`, def.stat, def.op, a.value));
  }
  if (card.corruption?.effect === 'emp_damage') out.push(mod('corruption', 'damage', 'more', 45));
  if (card.corruption?.effect === 'brick_damage') out.push(mod('corruption', 'damage', 'more', -20));
  return out;
}

export function supportBehavior(ids: readonly string[]): SupportBehavior {
  const out: SupportBehavior = {};
  for (const id of ids) Object.assign(out, Supports.get(id).behavior);
  return out;
}

/** Sum of all active Waystone modifiers for one hook. */
export function waystoneValue(run: RunState, stat: WaystoneStat): number {
  let total = 0;
  for (const id of run.waystone.modifierIds) {
    const def = WaystoneMods.get(id);
    if (def.stat === stat) total += def.value;
  }
  return total;
}

/* ---------------- triggers ---------------- */

export interface ActiveTrigger { trigger: Trigger; extraMods: Modifier[]; extraTurns: number }

export function globalTriggers(run: RunState, set: WeaponSet): ActiveTrigger[] {
  const out: ActiveTrigger[] = [];
  const add = (list: readonly Trigger[], extraMods: Modifier[] = [], extraTurns = 0): void => {
    for (const trigger of list) out.push({ trigger, extraMods, extraTurns });
  };
  for (const item of equipped(run)) {
    add(Items.get(item.defId).triggers);
    if (item.corruption?.effect === 'emp_damage') add([{ id: `${item.instanceId}:toll`, on: 'combat_start', effects: [{ kind: 'self_damage', amount: 3 }] }]);
    if (item.corruption?.effect === 'emp_cost') {
      add([{ id: `${item.instanceId}:surge`, on: 'turn_start', onTurn: 1, effects: [{ kind: 'energy', amount: 1 }, { kind: 'status', status: 'vulnerable', value: 1, turns: 1, to: 'self' }] }]);
    }
  }
  for (const s of run.spiritCards) {
    if (s.active) add(Spirits.get(s.defId).triggers, supportModifiers(s.socketedSupportIds), supportBehavior(s.socketedSupportIds).extraTurns ?? 0);
  }
  for (const id of run.allocatedAscendancyNodes) add(AscendancyNodes.get(id).triggers);
  for (const id of activePassiveIds(run, set)) add(Passives.get(id).triggers);
  for (const id of run.relicIds) add(Relics.get(id).triggers);
  return out;
}

/** The companion reserved through Spirit (or granted by Loyal Hellhound), if any. */
export function reservedCompanion(run: RunState, mods: readonly Modifier[]): { def: CompanionDef; spiritId: string; supports: string[] } | null {
  for (const s of run.spiritCards) {
    const def = Spirits.get(s.defId);
    if (s.active && def.companion) return { def: def.companion, spiritId: s.defId, supports: s.socketedSupportIds };
  }
  return hasFlag(mods, 'hellhound') ? { def: HELLHOUND, spiritId: 'hellhound', supports: [] } : null;
}
