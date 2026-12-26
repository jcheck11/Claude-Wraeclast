import type { CardDef } from '../../engine/types';
import { aftershock, breakArmor, buildup, consumeDot, dmg, dot, draw, energy, guard, heal, per, selfBuff, selfDamage, status } from '../dsl';

const C = 'titan' as const;
/** Titan archetypes: Slam / Stun and Bleed / Guard. */
export const TITAN_CARDS: CardDef[] = [
  // ---- Common (12, incl. starters)
  { id: 't_heavy_strike', name: 'Heavy Strike', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Physical')] },
  { id: 't_raise_shield', name: 'Raise Shield', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, tags: ['Guard'], targeting: 'self', sockets: 1, effects: [guard(5)] },
  { id: 't_ground_slam', name: 'Ground Slam', classId: C, tier: 'Common', starter: 1, archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Physical'], targeting: 'all', weaponSet: 1, sockets: 1, effects: [dmg(9, 'Physical', { to: 'all' }), buildup('stun', 10, { to: 'all' })] },
  { id: 't_skull_crack', name: 'Skull Crack', classId: C, tier: 'Common', starter: 1, archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(9, 'Physical'), status('vulnerable', 1, 2)] },
  { id: 't_boneshatter', name: 'Boneshatter', classId: C, tier: 'Common', archetype: 'slam', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(8, 'Physical', { bonus: { when: 'target_stunned', more: 100 } })] },
  { id: 't_rolling_slam', name: 'Rolling Slam', classId: C, tier: 'Common', archetype: 'slam', cost: 1, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Physical'], targeting: 'all', weaponSet: 1, sockets: 2, effects: [dmg(6, 'Physical', { to: 'all' })] },
  { id: 't_rend', name: 'Rend', classId: C, tier: 'Common', archetype: 'bleed', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(5, 'Physical'), dot('bleed', 3, 3)] },
  { id: 't_iron_bulwark', name: 'Iron Bulwark', classId: C, tier: 'Common', archetype: 'guard', cost: 2, tags: ['Guard'], targeting: 'self', weaponSet: 2, sockets: 1, effects: [guard(12), selfBuff('fortify', 3, 2)] },
  { id: 't_shield_bash', name: 'Shield Bash', classId: C, tier: 'Common', archetype: 'guard', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', weaponSet: 2, sockets: 1, effects: [dmg(4, 'Physical', { scale: per('player_guard', 0.6) })] },
  { id: 't_leaping_crush', name: 'Leaping Crush', classId: C, tier: 'Common', archetype: 'slam', cost: 1, tags: ['Attack', 'Melee', 'Slam', 'Movement', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Physical'), guard(4)] },
  { id: 't_seismic_cry', name: 'Seismic Cry', classId: C, tier: 'Common', archetype: 'guard', cost: 1, tags: ['Guard'], targeting: 'all', sockets: 1, effects: [guard(5), status('weak', 1, 1, { to: 'all' })] },
  { id: 't_blood_offering', name: 'Blood Offering', classId: C, tier: 'Common', archetype: 'bleed', cost: 0, tags: ['Physical'], targeting: 'self', sockets: 1, effects: [selfDamage(3), draw(2)] },
  // ---- Uncommon (12)
  { id: 't_sunder', name: 'Sunder', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Slam', 'Physical'], targeting: 'enemy', weaponSet: 1, sockets: 2, effects: [breakArmor(5), dmg(17, 'Physical')] },
  { id: 't_earthquake', name: 'Earthquake', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Physical'], targeting: 'all', weaponSet: 1, sockets: 1, effects: [dmg(9, 'Physical', { to: 'all' }), aftershock(70)] },
  { id: 't_perfect_strike', name: 'Perfect Strike', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Strike', 'Fire', 'Sly'], targeting: 'enemy', sockets: 1, effects: [dmg(17, 'Fire')] },
  { id: 't_hemorrhage', name: 'Hemorrhage', classId: C, tier: 'Uncommon', archetype: 'bleed', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Physical', { scale: per('target_bleed', 1) }), consumeDot('bleed')] },
  { id: 't_blood_rage', name: 'Blood Rage', classId: C, tier: 'Uncommon', archetype: 'bleed', cost: 1, tags: ['Physical'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [selfDamage(4), selfBuff('might', 2, -1)] },
  { id: 't_armour_breaker', name: 'Armour Breaker', classId: C, tier: 'Uncommon', archetype: 'guard', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [breakArmor(6), dmg(7, 'Physical'), draw(1)] },
  { id: 't_shield_wall', name: 'Shield Wall', classId: C, tier: 'Uncommon', archetype: 'guard', cost: 2, tags: ['Guard'], targeting: 'self', keywords: ['Retain'], weaponSet: 2, sockets: 1, effects: [guard(14), selfBuff('thorns', 4, 2)] },
  { id: 't_fortifying_cry', name: 'Fortifying Cry', classId: C, tier: 'Uncommon', archetype: 'guard', cost: 1, tags: ['Guard'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [guard(7), selfBuff('fortify', 6, -1)] },
  { id: 't_molten_blast', name: 'Molten Blast', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 2, tags: ['Attack', 'Projectile', 'Fire'], targeting: 'enemy', sockets: 2, effects: [dmg(13, 'Fire'), dot('ignite', 4, 3)] },
  { id: 't_volcanic_fissure', name: 'Volcanic Fissure', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 1, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Fire'], targeting: 'all', weaponSet: 1, sockets: 1, effects: [dmg(6, 'Fire', { to: 'all' }), dot('ignite', 2, 2, { to: 'all' })] },
  { id: 't_supercharged_slam', name: 'Supercharged Slam', classId: C, tier: 'Uncommon', archetype: 'slam', cost: 3, tags: ['Attack', 'Melee', 'Slam', 'AoE', 'Physical'], targeting: 'all', weaponSet: 1, sockets: 2, effects: [dmg(24, 'Physical', { to: 'all' })] },
  { id: 't_siphoning_strike', name: 'Siphoning Strike', classId: C, tier: 'Uncommon', archetype: 'bleed', cost: 1, tags: ['Attack', 'Melee', 'Strike', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(7, 'Physical'), dot('bleed', 2, 3), heal(2, { when: 'target_bleeding' })] },
  // ---- Rare (6)
  { id: 't_hammer_of_the_gods', name: 'Hammer of the Gods', classId: C, tier: 'Rare', archetype: 'slam', cost: 3, tags: ['Attack', 'Melee', 'Slam', 'Physical'], targeting: 'enemy', weaponSet: 1, cooldown: 2, sockets: 2, effects: [dmg(42, 'Physical')] },
  { id: 't_ancestral_warrior', name: 'Ancestral Warrior', classId: C, tier: 'Rare', archetype: 'slam', cost: 2, tags: ['Physical'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [selfBuff('might', 3, -1), selfBuff('focus', 25, -1)] },
  { id: 't_stampede', name: 'Stampede', classId: C, tier: 'Rare', archetype: 'slam', cost: 2, tags: ['Attack', 'Melee', 'Slam', 'Movement', 'AoE', 'Physical'], targeting: 'all', sockets: 1, effects: [dmg(5, 'Physical', { to: 'all', hits: 3 }), guard(5)] },
  { id: 't_seismic_fury', name: 'Seismic Fury', classId: C, tier: 'Rare', archetype: 'slam', cost: 1, tags: ['AoE', 'Physical'], targeting: 'all', keywords: ['Exhaust'], sockets: 1, effects: [buildup('stun', 50, { to: 'all' }), status('vulnerable', 1, 2, { to: 'all' })] },
  { id: 't_crimson_harvest', name: 'Crimson Harvest', classId: C, tier: 'Rare', archetype: 'bleed', cost: 2, tags: ['Attack', 'Melee', 'AoE', 'Physical'], targeting: 'all', sockets: 1, effects: [dmg(9, 'Physical', { to: 'all', bonus: { when: 'target_bleeding', more: 60 } }), dot('bleed', 4, 3, { to: 'all' }), heal(3)] },
  { id: 't_unbreakable', name: 'Unbreakable', classId: C, tier: 'Rare', archetype: 'guard', cost: 2, tags: ['Guard'], targeting: 'self', keywords: ['Exhaust'], weaponSet: 2, sockets: 1, effects: [guard(16), selfBuff('steadfast', 1, -1), energy(1, { when: 'player_low_hp' })] },
];
