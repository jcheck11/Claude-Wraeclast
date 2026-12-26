import { Affixes, Cards } from '../content';
import { cardModifiers, flatStat, globalModifiers, hasFlag, supportBehavior } from './modifiers';
import { Supports } from '../content';
import type { CardDef, CardInstance, CombatCard, Modifier, RunState, Tag } from './types';

/** Effective tags and keywords after corruption. */
export function cardTags(card: CardInstance): Tag[] {
  const tags = Cards.get(card.defId).tags;
  return card.corruption?.effect === 'mut_sly' && !tags.includes('Sly') ? [...tags, 'Sly'] : tags;
}
export function hasKeyword(card: CardInstance, kw: 'Exhaust' | 'Retain' | 'Innate' | 'Unplayable'): boolean {
  if (kw === 'Exhaust' && card.corruption?.effect === 'brick_exhaust') return true;
  if (kw === 'Retain' && card.corruption?.effect === 'mut_retain') return true;
  return Cards.get(card.defId).keywords?.includes(kw) ?? false;
}
export const dealsDamage = (def: CardDef): boolean => def.effects.some((e) => e.kind === 'damage');
export const isQuest = (card: CardInstance): boolean => Cards.get(card.defId).tier === 'Quest';
/** Quests, statuses and curses cannot be crafted on or socketed. */
export const isCraftable = (card: CardInstance): boolean => !['Quest', 'Status', 'Curse'].includes(Cards.get(card.defId).tier);

export interface CardCost { energy: number; hp: number; ammo: number }

export function getCardCost(run: RunState, card: CardInstance | CombatCard, mods: readonly Modifier[] = globalModifiers(run, run.combat?.activeWeaponSet ?? 1)): CardCost {
  const def = Cards.get(card.defId);
  const behavior = supportBehavior(card.socketedSupportIds);
  let energy = def.cost;
  for (const id of card.socketedSupportIds) energy += Supports.get(id).costDelta;
  if (card.corruption?.effect === 'emp_cost') energy -= 1;
  if ('afflictions' in card) {
    if (card.afflictions.includes('mana_siphoned')) energy += 1;
    if (card.playsThisCombat === 0) energy -= flatStat(cardModifiers(card), 'firstPlayDiscount');
  }
  energy = Math.max(0, energy);
  const paysHp = behavior.lifetap === true || hasFlag(mods, 'bloodMagic');
  return { energy: paysHp ? 0 : energy, hp: paysHp ? energy * 3 : 0, ammo: def.ammoCost ?? 0 };
}

/** Eternal Life: while Energy Shield holds, self-damage and HP costs do nothing. */
export const hpIsProtected = (run: RunState, mods: readonly Modifier[]): boolean =>
  hasFlag(mods, 'eternalLife') && (run.combat?.player.energyShield ?? 0) > 0;

/** Returns null when playable, otherwise a short reason for the UI. */
export function whyUnplayable(run: RunState, card: CombatCard, mods: readonly Modifier[] = globalModifiers(run, run.combat?.activeWeaponSet ?? 1)): string | null {
  const combat = run.combat;
  if (!combat || combat.outcome !== 'ongoing') return 'No active combat';
  if (hasKeyword(card, 'Unplayable')) return 'Unplayable';
  if (supportBehavior(card.socketedSupportIds).triggerOnFreeze) return 'Casts only when an enemy is Frozen';
  if (card.cooldown > 0) return `On cooldown (${card.cooldown})`;
  if (card.afflictions.includes('shackled')) return 'Shackled this turn';
  const cost = getCardCost(run, card, mods);
  if (cost.energy > combat.player.energy) return 'Not enough Energy';
  if (cost.ammo > combat.player.ammo) return 'Not enough Ammo';
  if (cost.hp > 0 && !hpIsProtected(run, mods) && run.hp <= cost.hp) return 'Not enough HP';
  return null;
}

export const affixText = (id: string, value: number): string => Affixes.get(id).text.replace('#', String(value));

/** Support legality (Section 4.1). Returns null when legal. */
export function supportIllegalReason(tags: readonly Tag[], socketed: readonly string[], maxSockets: number, supportId: string): string | null {
  const def = Supports.get(supportId);
  if (socketed.length >= maxSockets) return 'No empty socket';
  if (def.requiredTags.length > 0 && !def.requiredTags.some((t) => tags.includes(t))) return `Needs ${def.requiredTags.join(' or ')}`;
  const blocked = def.excludedTags.find((t) => tags.includes(t));
  if (blocked) return `Cannot support ${blocked}`;
  if (socketed.includes(supportId)) return 'Already socketed here';
  return null;
}
