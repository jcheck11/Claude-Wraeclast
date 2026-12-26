import type { CardDef } from '../../engine/types';
import { companion, dmg, doom, dot, draw, energy, es, guard, heal, per, selfBuff, selfDamage, status, buildup, consumeDot } from '../dsl';

const C = 'necromancer' as const;
/** Necromancer archetypes: Companion / Fire and Doom / Energy Shield. */
export const NECROMANCER_CARDS: CardDef[] = [
  // ---- Common (12, incl. starters)
  { id: 'n_chaos_bolt', name: 'Chaos Bolt', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, tags: ['Spell', 'Projectile', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Chaos')] },
  { id: 'n_bone_ward', name: 'Bone Ward', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, tags: ['Guard'], targeting: 'self', sockets: 1, effects: [guard(5)] },
  { id: 'n_command_dead', name: 'Command the Dead', classId: C, tier: 'Common', starter: 1, archetype: 'minion', cost: 1, tags: ['Spell', 'Minion', 'Physical'], targeting: 'enemy', sockets: 1, effects: [companion('attack', 4), guard(3)] },
  { id: 'n_despair', name: 'Despair', classId: C, tier: 'Common', starter: 1, archetype: 'doom', cost: 1, tags: ['Spell', 'Curse', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [doom(7), status('vulnerable', 1, 1)] },
  { id: 'n_essence_drain', name: 'Essence Drain', classId: C, tier: 'Common', archetype: 'doom', cost: 1, tags: ['Spell', 'Projectile', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [dmg(4, 'Chaos'), dot('poison', 3, 3)] },
  { id: 'n_contagion', name: 'Contagion', classId: C, tier: 'Common', archetype: 'doom', cost: 1, tags: ['Spell', 'AoE', 'Chaos'], targeting: 'all', sockets: 1, effects: [dot('poison', 2, 3, { to: 'all' }), doom(3, { to: 'all' })], note: 'When a Poisoned enemy with Doom dies, half its Doom spreads to all others.' },
  { id: 'n_unearth', name: 'Unearth', classId: C, tier: 'Common', archetype: 'minion', cost: 1, tags: ['Spell', 'Minion', 'AoE', 'Physical'], targeting: 'all', sockets: 1, effects: [dmg(5, 'Physical', { to: 'all' }), companion('heal', 4)] },
  { id: 'n_frost_bomb', name: 'Frost Bomb', classId: C, tier: 'Common', archetype: 'doom', cost: 2, tags: ['Spell', 'AoE', 'Cold'], targeting: 'all', sockets: 2, effects: [dmg(9, 'Cold', { to: 'all' }), buildup('freeze', 15, { to: 'all' })] },
  { id: 'n_soul_offering', name: 'Soul Offering', classId: C, tier: 'Common', archetype: 'doom', cost: 0, tags: ['Spell', 'Chaos'], targeting: 'self', sockets: 1, effects: [selfDamage(3), energy(1), draw(1)] },
  { id: 'n_spectral_shield', name: 'Spectral Shield', classId: C, tier: 'Common', archetype: 'doom', cost: 1, tags: ['Guard'], targeting: 'self', weaponSet: 2, sockets: 1, effects: [guard(4), es(5)] },
  { id: 'n_enfeeble', name: 'Enfeeble', classId: C, tier: 'Common', archetype: 'doom', cost: 1, tags: ['Spell', 'Curse', 'AoE', 'Chaos'], targeting: 'all', sockets: 1, effects: [status('weak', 1, 2, { to: 'all' }), doom(3, { to: 'all' })] },
  { id: 'n_flame_wall', name: 'Flame Wall', classId: C, tier: 'Common', archetype: 'minion', cost: 1, tags: ['Spell', 'AoE', 'Fire'], targeting: 'all', weaponSet: 1, sockets: 1, effects: [dmg(3, 'Fire', { to: 'all' }), dot('ignite', 3, 2, { to: 'all' })] },
  // ---- Uncommon (12)
  { id: 'n_doom_blast', name: 'Doom Blast', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 2, tags: ['Spell', 'Chaos'], targeting: 'enemy', sockets: 2, effects: [dmg(9, 'Chaos', { scale: per('target_doom', 0.6) }), doom(5)] },
  { id: 'n_hexblast', name: 'Hexblast', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 1, tags: ['Spell', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [dmg(8, 'Chaos', { bonus: { when: 'target_doomed', more: 40 } })] },
  { id: 'n_bone_storm', name: 'Bone Storm', classId: C, tier: 'Uncommon', archetype: 'minion', cost: 2, tags: ['Spell', 'Projectile', 'Physical'], targeting: 'random', sockets: 2, effects: [dmg(5, 'Physical', { to: 'random', hits: 4 })] },
  { id: 'n_bone_offering', name: 'Bone Offering', classId: C, tier: 'Uncommon', archetype: 'minion', cost: 1, tags: ['Guard', 'Minion'], targeting: 'self', sockets: 1, effects: [companion('heal', 10), guard(8)] },
  { id: 'n_pain_offering', name: 'Pain Offering', classId: C, tier: 'Uncommon', archetype: 'minion', cost: 1, tags: ['Spell', 'Minion', 'Physical'], targeting: 'enemy', sockets: 1, effects: [companion('empower', 1), companion('attack', 3), companion('attack', 3)] },
  { id: 'n_dark_pact', name: 'Dark Pact', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 1, tags: ['Spell', 'AoE', 'Chaos'], targeting: 'all', sockets: 1, effects: [selfDamage(4), dmg(11, 'Chaos', { to: 'all' })] },
  { id: 'n_vulnerability', name: 'Vulnerability', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 1, tags: ['Spell', 'Curse', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [status('vulnerable', 1, 3), doom(6)] },
  { id: 'n_raging_spirits', name: 'Raging Spirits', classId: C, tier: 'Uncommon', archetype: 'minion', cost: 1, tags: ['Spell', 'Minion', 'Fire'], targeting: 'random', sockets: 1, effects: [dmg(3, 'Fire', { to: 'random', hits: 3 }), dot('ignite', 2, 3, { to: 'random' })] },
  { id: 'n_profane_ritual', name: 'Profane Ritual', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 0, tags: ['Spell', 'Chaos'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [selfDamage(2), energy(2)] },
  { id: 'n_energy_nova', name: 'Veil Nova', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 2, tags: ['Spell', 'AoE', 'Lightning'], targeting: 'all', weaponSet: 2, sockets: 1, effects: [dmg(6, 'Lightning', { to: 'all', scale: per('player_es', 0.35) }), es(4)] },
  { id: 'n_temporal_chains', name: 'Temporal Chains', classId: C, tier: 'Uncommon', archetype: 'doom', cost: 1, tags: ['Spell', 'Curse', 'AoE'], targeting: 'all', sockets: 1, effects: [status('enfeeble', 20, 2, { to: 'all' }), draw(1)] },
  { id: 'n_detonate_dead', name: 'Detonate Dead', classId: C, tier: 'Uncommon', archetype: 'minion', cost: 2, tags: ['Spell', 'AoE', 'Fire'], targeting: 'all', weaponSet: 1, sockets: 2, effects: [dmg(12, 'Fire', { to: 'all' }), dot('ignite', 3, 2, { to: 'all' })] },
  // ---- Rare (6)
  { id: 'n_reapers_invocation', name: "Reaper's Invocation", classId: C, tier: 'Rare', archetype: 'doom', cost: 3, tags: ['Spell', 'Curse', 'Chaos'], targeting: 'enemy', cooldown: 1, sockets: 2, effects: [dmg(12, 'Chaos'), doom(24)] },
  { id: 'n_soulrend', name: 'Soulrend', classId: C, tier: 'Rare', archetype: 'doom', cost: 2, tags: ['Spell', 'Projectile', 'AoE', 'Chaos'], targeting: 'all', sockets: 1, effects: [dmg(10, 'Chaos', { to: 'all' }), dot('poison', 4, 3, { to: 'all' }), es(4)] },
  { id: 'n_army_of_the_dead', name: 'Army of the Dead', classId: C, tier: 'Rare', archetype: 'minion', cost: 2, tags: ['Spell', 'Minion', 'Physical'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [companion('summon', 0), companion('empower', 5), guard(6)] },
  { id: 'n_essence_harvest', name: 'Essence Harvest', classId: C, tier: 'Rare', archetype: 'doom', cost: 1, tags: ['Spell', 'Chaos'], targeting: 'enemy', sockets: 1, effects: [dmg(5, 'Chaos', { scale: per('target_poison', 1) }), consumeDot('poison'), es(6), draw(1)] },
  { id: 'n_cataclysm', name: 'Cataclysm', classId: C, tier: 'Rare', archetype: 'minion', cost: 3, tags: ['Spell', 'AoE', 'Fire'], targeting: 'all', keywords: ['Exhaust'], sockets: 2, effects: [dmg(26, 'Fire', { to: 'all' }), dot('ignite', 5, 3, { to: 'all' })] },
  { id: 'n_grim_ascension', name: 'Grim Ascension', classId: C, tier: 'Rare', archetype: 'doom', cost: 2, tags: ['Spell', 'Chaos'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [selfBuff('energized', 1, -1), selfBuff('fury', 15, -1), heal(3)] },
];
