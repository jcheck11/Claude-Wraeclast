import type { CardEffect, DamageType, DotId, EffectCondition, EffectScale, EffectTarget, LockId, Modifier, ScaleKey, StatusId, Tag, Trigger, TriggerEvent } from '../engine/types';

/** Terse, typed constructors used by the content files. */
interface Opt { to?: EffectTarget; when?: EffectCondition }
type DmgOpt = Opt & { hits?: number; scale?: EffectScale; bonus?: { when: EffectCondition; more: number } };

export const per = (key: ScaleKey, factor: number): EffectScale => ({ per: key, factor });
export const dmg = (amount: number, type: DamageType, o: DmgOpt = {}): CardEffect => ({ kind: 'damage', amount, type, ...o });
export const dot = (id: DotId, amount: number, turns: number, o: Opt = {}): CardEffect => ({ kind: 'dot', dot: id, amount, turns, ...o });
export const doom = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'doom', amount, ...o });
export const status = (id: StatusId, value: number, turns: number, o: Opt = {}): CardEffect => ({ kind: 'status', status: id, value, turns, ...o });
export const selfBuff = (id: StatusId, value: number, turns: number, o: Opt = {}): CardEffect => ({ kind: 'status', status: id, value, turns, to: 'self', ...o });
export const buildup = (lock: LockId, amount: number, o: Opt = {}): CardEffect => ({ kind: 'buildup', lock, amount, ...o });
export const breakArmor = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'armor_break', amount, ...o });
export const guard = (amount: number, o: Opt & { scale?: EffectScale } = {}): CardEffect => ({ kind: 'guard', amount, ...o });
export const es = (amount: number, o: Opt & { scale?: EffectScale } = {}): CardEffect => ({ kind: 'es', amount, ...o });
export const heal = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'heal', amount, ...o });
export const draw = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'draw', amount, ...o });
export const energy = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'energy', amount, ...o });
export const ammo = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'ammo', amount, ...o });
export const reload = (): CardEffect => ({ kind: 'reload' });
export const evasion = (amount: number, o: Opt = {}): CardEffect => ({ kind: 'evasion', amount, ...o });
export const flask = (amount: number): CardEffect => ({ kind: 'flask', amount });
export const selfDamage = (amount: number): CardEffect => ({ kind: 'self_damage', amount });
export const aftershock = (pct: number): CardEffect => ({ kind: 'aftershock', pct });
export const companion = (action: 'attack' | 'heal' | 'summon' | 'empower', amount: number, o: Opt = {}): CardEffect => ({ kind: 'companion', action, amount, ...o });
export const consumeDot = (id: DotId): CardEffect => ({ kind: 'consume_dot', dot: id });

type ModOpt = Pick<Modifier, 'requiredTags' | 'condition'>;
/** Builds a list of modifiers for one source with stable ids. */
export function mods(source: string, ...entries: [stat: string, op: Modifier['op'], value: number, opt?: ModOpt | Tag[]][]): Modifier[] {
  return entries.map(([stat, op, value, opt], i) => ({
    id: `${source}#${i}`, source, stat, op, value,
    ...(Array.isArray(opt) ? { requiredTags: opt } : opt),
  }));
}

export function trig(id: string, on: TriggerEvent, effects: CardEffect[], opt: Omit<Partial<Trigger>, 'id' | 'on' | 'effects'> = {}): Trigger {
  return { id, on, effects, ...opt };
}
