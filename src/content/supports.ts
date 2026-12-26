import type { GemColor, Modifier, SupportBehavior, SupportDef, Tag } from '../engine/types';
import { mods } from './dsl';

interface Extra {
  excluded?: Tag[];
  behavior?: SupportBehavior;
  cost?: number;
  spirit?: number;
  archiveId?: string;
}
type ModEntry = Parameters<typeof mods>[1];

function support(id: string, name: string, colors: GemColor[], requiredTags: Tag[], description: string, entries: ModEntry[], x: Extra = {}): SupportDef {
  const modifiers: Modifier[] = mods(`support:${id}`, ...entries);
  return {
    id, name, colors, requiredTags, description, modifiers,
    excludedTags: x.excluded ?? [],
    behavior: x.behavior ?? {},
    costDelta: x.cost ?? 0,
    spiritCostDelta: x.spirit ?? 10,
    ...(x.archiveId ? { archiveId: x.archiveId } : {}),
  };
}

/** Section 4.1 roster: 14 available from run 1, 6 unlocked through the Atlas Archive. */
export const SUPPORTS: SupportDef[] = [
  support('brutality', 'Brutality', ['red'], ['Physical'], '35% More Physical damage. Deals no Elemental or Chaos damage.', [['damage', 'more', 35, ['Physical']]], { behavior: { physicalOnly: true } }),
  support('multistrike', 'Multistrike', ['red'], ['Melee', 'Strike'], 'Repeats once at 60% damage. +1 Energy cost.', [], { behavior: { repeatPct: 60 }, cost: 1, excluded: ['Spirit'] }),
  support('overpower', 'Overpower', ['red'], ['Attack'], '60% More Stun Buildup.', [['stunBuildup', 'more', 60]]),
  support('lifetap', 'Lifetap', ['red'], [], 'Costs 3 HP per Energy instead of Energy.', [], { behavior: { lifetap: true }, excluded: ['Spirit'] }),
  support('executioner', 'Executioner', ['red'], ['Attack', 'Spell'], '40% More damage against targets below 50% HP.', [['damage', 'more', 40, { condition: 'target_low_hp' }]]),
  support('meat_shield', 'Meat Shield', ['red'], ['Minion'], 'Companion gains 40% more Max HP and intercepts hits aimed at you.', [['companionHp', 'more', 40]], { behavior: { companionIntercept: true }, spirit: 15 }),
  support('heavy_swing', 'Heavy Swing', ['red'], ['Melee'], '30% More Melee damage. 10% less Stun Buildup.', [['damage', 'more', 30, ['Melee']], ['stunBuildup', 'more', -10]]),
  support('chain', 'Chain', ['green'], ['Projectile'], 'Hits bounce to 1 random other enemy at 75% damage.', [], { behavior: { chainPct: 75 }, excluded: ['AoE'] }),
  support('fork', 'Fork', ['green'], ['Projectile'], 'Hits 2 enemies for 65% damage each.', [], { behavior: { forkPct: 65 }, excluded: ['AoE'], archiveId: 'pool_1' }),
  support('culling_strike', 'Culling Strike', ['green'], ['Attack', 'Spell'], 'After damage, kills non-Bosses below 20% HP and Bosses below 10%.', [], { behavior: { cullNormal: 20, cullBoss: 10 }, archiveId: 'pool_2' }),
  support('glaciation', 'Glaciation', ['blue', 'green'], ['Cold'], '50% More Freeze Buildup.', [['freezeBuildup', 'more', 50]]),
  support('biting_frost', 'Biting Frost', ['green'], ['Attack', 'Spell'], 'Consumes Freeze on the target to deal 80% More damage.', [], { behavior: { consumeFreezeMore: 80 }, archiveId: 'pool_2' }),
  support('deadly_poison', 'Deadly Poison', ['green'], ['Attack', 'Spell'], '40% More Poison damage. 20% Less hit damage.', [['poisonDamage', 'more', 40], ['damage', 'more', -20]]),
  support('acceleration', 'Acceleration', ['green'], ['Movement', 'Guard'], 'Gain 1 Evasion Charge when played. +1 Energy cost.', [], { behavior: { evasionOnPlay: 1 }, cost: 1, excluded: ['Spirit'] }),
  support('magnified_effect', 'Magnified Effect', ['blue'], ['Attack', 'Spell'], 'Single-target becomes AoE at 70% damage. +1 Energy cost.', [], { behavior: { aoePct: 70 }, cost: 1, excluded: ['AoE', 'Spirit'], archiveId: 'pool_3' }),
  support('conduction', 'Conduction', ['blue'], ['Lightning'], '50% More Electrocute Buildup.', [['electrocuteBuildup', 'more', 50]]),
  support('inspiration', 'Inspiration', ['blue'], [], 'Costs 1 less Energy. Exhausts after 2 plays each combat.', [], { behavior: { exhaustAfterPlays: 2 }, cost: -1, excluded: ['Spirit'] }),
  support('persistence', 'Persistence', ['blue'], [], 'Buffs, debuffs and damage over time last 1 additional turn.', [], { behavior: { extraTurns: 1 } }),
  support('hourglass', 'Hourglass', ['blue'], ['Attack', 'Spell'], '45% More damage. Adds a 2-turn Cooldown.', [['damage', 'more', 45]], { behavior: { cooldown: 2 }, excluded: ['Spirit'], archiveId: 'pool_1' }),
  support('cast_on_freeze', 'Cast on Freeze', ['blue'], ['Spell'], 'Cannot be played by hand. Casts for free when any enemy is Frozen (once per turn).', [], { behavior: { triggerOnFreeze: true }, excluded: ['Spirit'], archiveId: 'pool_3' }),
];
