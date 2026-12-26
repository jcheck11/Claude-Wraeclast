import { Cards, Relics } from '../content';
import { affixText, cardTags, hasKeyword } from './cards';
import { AFFLICTIONS } from './combat';
import { corruptionText } from './crafting';
import type { AilmentId, CardEffect, CardInstance, EffectCondition, EnemyMove, LockId, QuestObjective, ScaleKey, StatusId, SupportDef } from './types';

/** Plain-language names and rules for everything the UI explains in tooltips. */
export const STATUS_INFO: Record<StatusId, { name: string; text: (v: number) => string; good: boolean }> = {
  weak: { name: 'Weak', text: () => 'Deals 25% less damage.', good: false },
  vulnerable: { name: 'Vulnerable', text: () => 'Takes 50% more damage.', good: false },
  might: { name: 'Might', text: (v) => `+${v} damage per hit.`, good: true },
  fury: { name: 'Fury', text: (v) => `${v}% increased damage.`, good: true },
  fortify: { name: 'Fortify', text: (v) => `+${v} Armor.`, good: true },
  focus: { name: 'Focus', text: (v) => `${v}% increased Stun, Freeze and Electrocute Buildup.`, good: true },
  thorns: { name: 'Thorns', text: (v) => `Attackers take ${v} Physical damage.`, good: true },
  regen: { name: 'Regeneration', text: (v) => `Heals ${v} HP each turn.`, good: true },
  enfeeble: { name: 'Enfeebled', text: (v) => `Deals ${v}% less damage.`, good: false },
  staggered: { name: 'Staggered', text: () => '1 less Energy next turn.', good: false },
  energized: { name: 'Energized', text: (v) => `+${v} Energy each turn.`, good: true },
  steadfast: { name: 'Steadfast', text: () => 'Guard is kept between turns.', good: true },
};
export const AILMENT_INFO: Record<AilmentId, { name: string; text: string }> = {
  stun: { name: 'Heavy Stun', text: 'At 100% Buildup the enemy loses its next action and takes 30% more damage.' },
  freeze: { name: 'Freeze', text: 'At 100% Buildup the enemy is Frozen and loses its next action. Some effects shatter Frozen targets.' },
  electrocute: { name: 'Electrocute', text: 'At 100% Buildup the enemy is Electrocuted and loses its next action.' },
  ignite: { name: 'Ignite', text: 'Fire damage at the start of its turn. Ignores Guard and Armor.' },
  bleed: { name: 'Bleed', text: 'Physical damage at the start of its turn. Ignores Guard and Armor.' },
  poison: { name: 'Poison', text: 'Chaos damage at the start of its turn. Ignores Guard and Armor.' },
  doom: { name: 'Doom', text: 'At the end of your turn, kills the enemy if Doom is at least its remaining HP, Guard and Energy Shield.' },
};
export const QUEST_TEXT: Record<QuestObjective, string> = {
  shatter: 'Shatter Frozen enemies', stun: 'Heavy Stun enemies', full_es: 'Win combats with full Energy Shield', elite: 'Slay Elites',
};
const LOCK_NAME: Record<LockId, string> = { stun: 'Stun', freeze: 'Freeze', electrocute: 'Electrocute' };

const WHEN: Record<EffectCondition, string> = {
  target_frozen: 'the target is Frozen', target_stunned: 'the target is Stunned', target_electrocuted: 'the target is Electrocuted', target_low_hp: 'the target is below 50% HP',
  target_full_hp: 'the target is at full HP', target_bleeding: 'the target is Bleeding', target_poisoned: 'the target is Poisoned', target_ignited: 'the target is Ignited',
  target_vulnerable: 'the target is Vulnerable', target_doomed: 'the target has Doom', target_broken: "the target's Armor is broken", first_card: 'this is your first card this turn',
  has_companion: 'you have a Companion', has_guard: 'you have Guard', has_es: 'you have Energy Shield', no_ammo: 'you have no Ammo', player_low_hp: 'you are below 50% HP',
};
const PER: Record<ScaleKey, string> = {
  player_guard: 'your Guard', player_es: 'your Energy Shield', player_armor: 'your Armor', player_missing_hp: 'your missing HP', cards_played: 'cards played this turn', ammo: 'your Ammo',
  companion_hp: "your Companion's HP", evasion: 'your Evasion Charges', target_doom: "the target's Doom", target_bleed: "the target's Bleed", target_poison: "the target's Poison",
  target_ignite: "the target's Ignite", exhausted: 'your Exhausted cards', hand_size: 'cards in hand',
};
const scaled = (s: { per: ScaleKey; factor: number } | undefined): string => (!s ? '' : s.factor === 1 ? ` + ${PER[s.per]}` : s.factor > 1 ? ` + ${s.factor}x ${PER[s.per]}` : ` + ${Math.round(s.factor * 100)}% of ${PER[s.per]}`);
const turnsText = (turns: number): string => (turns < 0 ? ' this combat' : ` for ${turns} turn${turns === 1 ? '' : 's'}`);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

export function effectText(e: CardEffect): string {
  const to = e.to === 'all' ? ' to all enemies' : e.to === 'random' ? ' to a random enemy' : '';
  const body = ((): string => {
    switch (e.kind) {
      case 'damage': {
        const bonus = e.bonus ? `. ${e.bonus.more}% More if ${WHEN[e.bonus.when]}` : '';
        const hits = (e.hits ?? 1) > 1 ? (e.to === 'random' ? ` to random enemies, ${e.hits} times` : `${to}, ${e.hits} times`) : to;
        return `Deal ${e.amount}${scaled(e.scale)} ${e.type} damage${hits}${bonus}`;
      }
      case 'dot': return `Apply ${AILMENT_INFO[e.dot].name} ${e.amount}${turnsText(e.turns)}${to}`;
      case 'consume_dot': return `Consume ${AILMENT_INFO[e.dot].name}`;
      case 'doom': return `Apply ${e.amount} Doom${to}`;
      case 'status': {
        const info = STATUS_INFO[e.status];
        if (e.status === 'energized') return `Gain ${e.value} Energy each turn${turnsText(e.turns)}`;
        const amount = e.status === 'weak' || e.status === 'vulnerable' || e.status === 'steadfast' || e.status === 'staggered' ? '' : ` ${e.value}${['fury', 'focus', 'enfeeble'].includes(e.status) ? '%' : ''}`;
        return `${e.to === 'self' ? 'Gain' : 'Apply'} ${info.name}${amount}${turnsText(e.turns)}${to}`;
      }
      case 'buildup': return `+${e.amount}% ${LOCK_NAME[e.lock]} Buildup${to}`;
      case 'armor_break': return `Break ${e.amount} Armor${e.to === 'all' ? ' on all enemies' : ''}`;
      case 'guard': return `Gain ${e.amount}${scaled(e.scale)} Guard`;
      case 'es': return `Restore ${e.amount}${scaled(e.scale)} Energy Shield`;
      case 'heal': return `Heal ${e.amount} HP`;
      case 'draw': return `Draw ${plural(e.amount, 'card')}`;
      case 'energy': return `Gain ${e.amount} Energy`;
      case 'ammo': return `Load ${e.amount} Ammo`;
      case 'reload': return 'Reload';
      case 'evasion': return `Gain ${plural(e.amount, 'Evasion Charge')}`;
      case 'flask': return `Gain ${e.amount} Flask Charges`;
      case 'cure': return 'Remove your worst damage over time';
      case 'self_damage': return `Lose ${e.amount} HP`;
      case 'aftershock': return `Aftershock: ${e.pct}% of this damage again at end of turn`;
      case 'companion':
        return e.action === 'attack' ? `Your Companion strikes for its damage + ${e.amount}` : e.action === 'heal' ? `Heal your Companion for ${e.amount}`
          : e.action === 'summon' ? 'Summon or fully restore a Companion' : `Your Companion gains +${e.amount} damage this combat`;
      case 'add_card': return `Add ${plural(e.count, Cards.get(e.cardId).name)} to your ${e.pile === 'draw' ? 'draw pile' : e.pile === 'discard' ? 'discard pile' : 'hand'}`;
    }
  })();
  return e.when ? `If ${WHEN[e.when]}: ${body.charAt(0).toLowerCase()}${body.slice(1)}` : body;
}

/** The rules text printed on a card. */
export function cardLines(card: CardInstance): string[] {
  const def = Cards.get(card.defId);
  const lines: string[] = [];
  if (def.quest) {
    const reward = def.quest.rewardKind === 'card' ? Cards.get(def.quest.rewardId).name : Relics.get(def.quest.rewardId).name;
    lines.push(`Quest: ${QUEST_TEXT[def.quest.objective]} (${card.questProgress ?? 0}/${def.quest.required})`, `Reward: ${reward}`);
  }
  lines.push(...def.effects.map(effectText));
  if (def.handBurn) lines.push(`Lose ${def.handBurn} HP if in hand at end of turn`);
  if (def.note) lines.push(def.note);
  if (def.cooldown) lines.push(`Cooldown ${def.cooldown}`);
  const kws = (['Innate', 'Retain', 'Exhaust', 'Unplayable'] as const).filter((k) => hasKeyword(card, k));
  if (kws.length > 0) lines.push(kws.join(', '));
  return lines;
}
/** One entry per keyword, status and ailment the card uses, for its tooltip. */
export function cardGlossary(card: CardInstance): { name: string; text: string }[] {
  const def = Cards.get(card.defId);
  const out = new Map<string, string>();
  const tags = cardTags(card);
  if (hasKeyword(card, 'Innate')) out.set('Innate', 'Always in your opening hand.');
  if (hasKeyword(card, 'Retain')) out.set('Retain', 'Stays in your hand at the end of your turn.');
  if (hasKeyword(card, 'Exhaust')) out.set('Exhaust', 'Removed until the end of combat once played.');
  if (tags.includes('Sly')) out.set('Sly', '30% More damage as the first card you play each turn.');
  if (def.weaponSet) out.set(`Set ${def.weaponSet === 1 ? 'I' : 'II'}`, 'Playing it switches to this Weapon Set first, along with its passives.');
  if (def.ammoCost) out.set('Ammo', 'Needs loaded Ammo. Reload to refill.');
  for (const e of def.effects) {
    if (e.kind === 'status') out.set(STATUS_INFO[e.status].name, STATUS_INFO[e.status].text(e.value));
    if (e.kind === 'dot' || e.kind === 'consume_dot') out.set(AILMENT_INFO[e.dot].name, AILMENT_INFO[e.dot].text);
    if (e.kind === 'doom') out.set(AILMENT_INFO.doom.name, AILMENT_INFO.doom.text);
    if (e.kind === 'buildup') out.set(AILMENT_INFO[e.lock].name, AILMENT_INFO[e.lock].text);
    if (e.kind === 'armor_break') out.set('Break Armor', 'Lowers Armor for the rest of combat. Below 0, the target takes more Physical damage.');
    if (e.kind === 'evasion') out.set('Evasion Charge', 'Negates the next single hit, or halves a multi-hit or Slam.');
  }
  return [...out].map(([name, text]) => ({ name, text }));
}
export const affixLines = (o: { affixes: { id: string; name: string; value: number }[] }): string[] => o.affixes.map((a) => affixText(a.id, a.value));
export const corruptionLine = (o: CardInstance): string | null => (o.corruption ? corruptionText(o.corruption, 'card') : null);

export const supportLine = (s: SupportDef): string => {
  const needs = s.requiredTags.length > 0 ? `Supports ${s.requiredTags.join(' or ')}` : 'Supports any card';
  return s.excludedTags.length > 0 ? `${needs}, not ${s.excludedTags.join(' or ')}` : needs;
};

/** What an enemy move does apart from its damage number. */
export function enemyMoveText(m: EnemyMove): string {
  const parts: string[] = [];
  if (m.damage) parts.push(`${m.damage}${(m.hits ?? 1) > 1 ? ` x${m.hits}` : ''} ${m.damageType ?? 'Physical'} damage`);
  if (m.kind === 'slam_aoe') parts.push('Slam: hits your Companion too, and Staggers you if unblocked');
  if (m.guard) parts.push(`Gains ${m.guard} Guard`);
  if (m.guardAll) parts.push(`All enemies gain ${m.guardAll} Guard`);
  if (m.heal) parts.push(`Heals ${m.heal} HP`);
  if (m.evasion) parts.push(`Gains ${plural(m.evasion, 'Evasion Charge')}`);
  if (m.selfStatus) parts.push(`Gains ${STATUS_INFO[m.selfStatus.id].name} ${m.selfStatus.value}`);
  if (m.playerStatus) parts.push(`Makes you ${STATUS_INFO[m.playerStatus.id].name}${turnsText(m.playerStatus.turns)}`);
  if (m.playerDot) parts.push(`Inflicts ${AILMENT_INFO[m.playerDot.id].name} ${m.playerDot.perTurn}${turnsText(m.playerDot.turns)}`);
  if (m.affliction) parts.push(`Afflicts ${plural(m.affliction.count, 'card')} with ${AFFLICTIONS[m.affliction.id].name}`);
  return parts.length > 0 ? `${parts.join('. ')}.` : '';
}
