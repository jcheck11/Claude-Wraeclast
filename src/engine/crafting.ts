import { Affixes, Cards, Items } from '../content';
import { AFFIXES } from '../content/items';
import { cardTags, dealsDamage, isCraftable } from './cards';
import { chance, pick, pickWeighted, randInt, type RandomFn } from './rng';
import type { AffixDef, CardAffix, CardInstance, Corruption, CorruptionEffect, CurrencyId, EquipmentItem, VaalOutcome } from './types';

export const CURRENCIES: Record<CurrencyId, { name: string; short: string; description: string }> = {
  transmute: { name: 'Orb of Transmutation', short: 'Transmute', description: 'Upgrades a Normal card or item to Magic with 1 random Affix.' },
  augment: { name: 'Orb of Augmentation', short: 'Augment', description: 'Adds a 2nd Affix of the opposite slot to a Magic card or item.' },
  regal: { name: 'Regal Orb', short: 'Regal', description: 'Upgrades a Magic card or item to Rare and adds an Affix.' },
  chaos: { name: 'Chaos Orb', short: 'Chaos', description: 'Replaces 1 random Affix on a Rare card or item.' },
  jeweller: { name: "Jeweller's Orb", short: 'Jeweller', description: 'Adds 1 Support Socket to a Skill Card, up to 3.' },
  vaal: { name: 'Vaal Orb', short: 'Vaal', description: 'Corrupts a card or item. Unpredictable and permanent: it can never be crafted again.' },
};
export const CURRENCY_IDS = Object.keys(CURRENCIES) as CurrencyId[];
export const MAX_SOCKETS = 3;

export type CraftTarget = { kind: 'card'; card: CardInstance } | { kind: 'equipment'; item: EquipmentItem };
const objectOf = (t: CraftTarget): CardInstance | EquipmentItem => (t.kind === 'card' ? t.card : t.item);

/** Affixes this target can still roll: right category, tag-compatible, not a duplicate. */
export function eligibleAffixes(t: CraftTarget, slot?: 'prefix' | 'suffix', exclude: readonly string[] = []): AffixDef[] {
  const owned = [...objectOf(t).affixes.map((a) => a.id), ...exclude];
  return AFFIXES.filter((a) => {
    if (slot && a.slot !== slot) return false;
    if (owned.includes(a.id)) return false;
    if (t.kind === 'equipment') return a.target === (Items.get(t.item.defId).flask ? 'flask' : 'gear');
    if (a.target !== 'card') return false;
    if (a.needsDamage && !dealsDamage(Cards.get(t.card.defId))) return false;
    return !a.anyTags || a.anyTags.some((tag) => cardTags(t.card).includes(tag));
  });
}

export function rollAffix(rand: RandomFn, t: CraftTarget, slot?: 'prefix' | 'suffix', exclude: readonly string[] = []): CardAffix | null {
  const pool = eligibleAffixes(t, slot, exclude);
  if (pool.length === 0) return null;
  const def = pick(rand, pool);
  return { id: def.id, name: def.name, slot: def.slot, value: randInt(rand, def.range[0], def.range[1]) };
}

/** Rebuilds the display name of a piece of gear from its affixes. */
export function itemDisplayName(item: EquipmentItem): string {
  const base = Items.get(item.defId).name;
  const pre = item.affixes.find((a) => a.slot === 'prefix');
  const suf = item.affixes.find((a) => a.slot === 'suffix');
  return [pre?.name, base, suf?.name].filter(Boolean).join(' ');
}

/** Null when the orb can be used, otherwise a player-facing reason. */
export function whyCannotCraft(orb: CurrencyId, t: CraftTarget): string | null {
  const o = objectOf(t);
  if (o.corrupted) return 'Corrupted: cannot be modified';
  if (t.kind === 'card' && !isCraftable(t.card)) return 'This card cannot be crafted';
  switch (orb) {
    case 'transmute': return o.rarity === 'Normal' ? null : 'Needs a Normal target';
    case 'augment':
      if (o.rarity !== 'Magic') return 'Needs a Magic target';
      return o.affixes.length === 1 ? null : 'Already has 2 Affixes';
    case 'regal': return o.rarity === 'Magic' ? null : 'Needs a Magic target';
    case 'chaos':
      if (o.rarity !== 'Rare') return 'Needs a Rare target';
      return o.affixes.length > 0 && eligibleAffixes(t).length > 0 ? null : 'No other Affix can roll';
    case 'jeweller':
      if (t.kind !== 'card') return 'Only Skill Cards have sockets';
      return t.card.maxSockets < MAX_SOCKETS ? null : `Already at ${MAX_SOCKETS} sockets`;
    case 'vaal': return null;
  }
}

export const VAAL_WEIGHTS: readonly (readonly [VaalOutcome, number])[] = [['empowered', 35], ['socket', 25], ['mutation', 25], ['brick', 15]];

export function rollCorruption(rand: RandomFn, t: CraftTarget, forced?: VaalOutcome): Corruption {
  const outcome = forced ?? pickWeighted(rand, VAAL_WEIGHTS);
  const damaging = t.kind === 'equipment' || dealsDamage(Cards.get(t.card.defId));
  const coin = chance(rand, 50);
  let effect: CorruptionEffect;
  switch (outcome) {
    case 'empowered': effect = damaging && coin ? 'emp_damage' : 'emp_cost'; break;
    case 'socket': effect = 'socket'; break;
    case 'mutation': effect = damaging && coin ? 'mut_chaos' : chance(rand, 50) ? 'mut_retain' : 'mut_sly'; break;
    case 'brick': effect = damaging && coin ? 'brick_damage' : 'brick_exhaust'; break;
  }
  return { outcome, effect };
}

/** Marks the target corrupted. Card sockets may reach 4 this way. */
export function corrupt(rand: RandomFn, t: CraftTarget, forced?: VaalOutcome): VaalOutcome {
  const o = objectOf(t);
  const corruption = rollCorruption(rand, t, forced);
  o.corrupted = true;
  o.corruption = corruption;
  if (t.kind === 'card' && corruption.effect === 'socket') t.card.maxSockets += 1;
  return corruption.outcome;
}

const CORRUPTION_TEXT: Record<CorruptionEffect, { card: string; gear: string }> = {
  emp_damage: { card: '45% More damage. Deals 3 damage to you when played.', gear: '10% More damage. Lose 3 HP at the start of combat.' },
  emp_cost: { card: 'Costs 1 less Energy. Applies 1 Vulnerable to you when played.', gear: '+1 Energy and 1 Vulnerable on turn 1 of combat.' },
  socket: { card: '+1 Support Socket.', gear: '+12 Max Spirit.' },
  mut_chaos: { card: 'All damage is converted to Chaos.', gear: '20% increased Chaos damage and +15% Chaos Resistance.' },
  mut_retain: { card: 'Gains Retain.', gear: 'Retain 15% of Guard between turns.' },
  mut_sly: { card: 'Gains Sly.', gear: 'The first card each turn deals 12% More damage.' },
  brick_damage: { card: '20% Less damage.', gear: '6% Less damage.' },
  brick_exhaust: { card: 'Gains Exhaust.', gear: '-6 Max HP.' },
};
export const corruptionText = (c: Corruption, kind: 'card' | 'gear'): string => CORRUPTION_TEXT[c.effect][kind];

/** Applies an orb in place. Callers must have checked whyCannotCraft. */
export function applyOrb(rand: RandomFn, orb: CurrencyId, t: CraftTarget): { corruption?: VaalOutcome } {
  const reason = whyCannotCraft(orb, t);
  if (reason) throw new Error(`Illegal craft: ${reason}`);
  const o = objectOf(t);
  const push = (a: CardAffix | null): void => {
    if (a) o.affixes.push(a);
  };
  let corruption: VaalOutcome | undefined;
  switch (orb) {
    case 'transmute':
      o.rarity = 'Magic';
      push(rollAffix(rand, t));
      break;
    case 'augment':
      push(rollAffix(rand, t, o.affixes[0].slot === 'prefix' ? 'suffix' : 'prefix'));
      break;
    case 'regal':
      o.rarity = 'Rare';
      push(rollAffix(rand, t));
      break;
    case 'chaos': {
      const i = Math.floor(rand() * o.affixes.length);
      const next = rollAffix(rand, t);
      if (next) o.affixes[i] = next;
      break;
    }
    case 'jeweller':
      if (t.kind === 'card') t.card.maxSockets += 1;
      break;
    case 'vaal':
      corruption = corrupt(rand, t);
      break;
  }
  if (t.kind === 'equipment') {
    t.item.name = itemDisplayName(t.item);
    syncFlask(t.item);
  }
  return corruption ? { corruption } : {};
}

/** Flask capacity and per-use cost follow from base + affixes. */
export function syncFlask(item: EquipmentItem): void {
  const flask = Items.get(item.defId).flask;
  if (!flask) return;
  const value = (stat: string): number => item.affixes.filter((a) => Affixes.get(a.id).stat === stat).reduce((s, a) => s + a.value, 0);
  item.maxCharges = flask.charges + value('flaskMaxCharges');
  item.chargesPerUse = Math.max(5, flask.perUse - value('flaskCostLess'));
  item.charges = Math.min(item.charges ?? item.maxCharges, item.maxCharges);
}
