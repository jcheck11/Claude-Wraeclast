import type { CardDef } from '../../engine/types';
import { breakArmor, buildup, dmg, dot, draw, flask, guard, selfBuff, status } from '../dsl';

const C = 'neutral' as const;
/** 8 Neutral skills available to every class. */
export const NEUTRAL_CARDS: CardDef[] = [
  { id: 'x_portal_scroll', name: 'Portal Scroll', classId: C, tier: 'Neutral', archetype: 'utility', cost: 0, tags: ['Movement'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [draw(3)] },
  { id: 'x_whetstone', name: 'Whetstone', classId: C, tier: 'Neutral', archetype: 'utility', cost: 0, tags: ['Physical'], targeting: 'self', sockets: 1, effects: [selfBuff('might', 2, 1)] },
  { id: 'x_glass_shard', name: 'Glass Shard', classId: C, tier: 'Neutral', archetype: 'damage', cost: 0, tags: ['Attack', 'Projectile', 'Physical'], targeting: 'enemy', keywords: ['Exhaust'], sockets: 1, effects: [dmg(9, 'Physical')] },
  { id: 'x_flask_draught', name: 'Hurried Draught', classId: C, tier: 'Neutral', archetype: 'utility', cost: 1, tags: ['Guard'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [guard(5), flask(25)] },
  { id: 'x_spark', name: 'Spark', classId: C, tier: 'Neutral', archetype: 'damage', cost: 1, tags: ['Spell', 'Projectile', 'Lightning'], targeting: 'random', sockets: 2, effects: [dmg(3, 'Lightning', { to: 'random', hits: 4 })] },
  { id: 'x_ice_nova', name: 'Ice Nova', classId: C, tier: 'Neutral', archetype: 'damage', cost: 1, tags: ['Spell', 'AoE', 'Cold'], targeting: 'all', sockets: 1, effects: [dmg(4, 'Cold', { to: 'all' }), buildup('freeze', 15, { to: 'all' })] },
  { id: 'x_firebrand', name: 'Firebrand', classId: C, tier: 'Neutral', archetype: 'damage', cost: 1, tags: ['Attack', 'Strike', 'Melee', 'Fire'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Fire'), dot('ignite', 3, 2)] },
  { id: 'x_warding_sigil', name: 'Warding Sigil', classId: C, tier: 'Neutral', archetype: 'utility', cost: 1, tags: ['Guard', 'Curse'], targeting: 'enemy', sockets: 1, effects: [guard(6), status('weak', 1, 1)] },
];

/** Transformed faces of the two card-reward quests. They only exist by completing their Quest Card. */
export const QUEST_REWARD_CARDS: CardDef[] = [
  { id: 'q_reward_glacial_tomb', name: 'Glacial Tomb', classId: C, tier: 'QuestReward', archetype: 'freeze', cost: 1, tags: ['Spell', 'AoE', 'Cold'], targeting: 'all', sockets: 2, effects: [dmg(13, 'Cold', { to: 'all', bonus: { when: 'target_frozen', more: 100 } }), buildup('freeze', 30, { to: 'all' })], flavor: 'Three shattered. The fourth watches from within the ice.' },
  { id: 'q_reward_worldbreaker', name: 'Worldbreaker', classId: C, tier: 'QuestReward', archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Physical'], targeting: 'all', sockets: 2, effects: [breakArmor(5, { to: 'all' }), dmg(20, 'Physical', { to: 'all', bonus: { when: 'target_stunned', more: 60 } })], flavor: 'The ground remembers every blow.' },
];

/** Status and curse cards created by blessings, events and enemies. */
export const TOKEN_CARDS: CardDef[] = [
  { id: 'z_corroded', name: 'Corroded', classId: C, tier: 'Status', archetype: 'curse', cost: 0, tags: [], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], handBurn: 1, flavor: 'Rust finds every seam.' },
  { id: 'z_curse_dread', name: 'Lingering Dread', classId: C, tier: 'Curse', archetype: 'curse', cost: 0, tags: ['Curse'], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], handBurn: 2, flavor: 'It knows your name now.' },
  { id: 'z_curse_burden', name: "Exile's Burden", classId: C, tier: 'Curse', archetype: 'curse', cost: 1, tags: ['Curse'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [], flavor: 'Set it down, for a price.' },
];
