import type { CardDef } from '../../engine/types';
import { ammo, breakArmor, buildup, dmg, dot, draw, energy, evasion, guard, reload, selfBuff, status } from '../dsl';

const C = 'mercenary' as const;
/** Mercenary archetypes: Freeze / Shatter and Electrocute / Sly. */
export const MERCENARY_CARDS: CardDef[] = [
  // ---- Common (12, incl. starters)
  { id: 'm_bolt_shot', name: 'Bolt Shot', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(8, 'Physical')] },
  { id: 'm_take_cover', name: 'Take Cover', classId: C, tier: 'Common', starter: 4, archetype: 'core', cost: 1, tags: ['Guard'], targeting: 'self', sockets: 1, effects: [guard(5)] },
  { id: 'm_tactical_reload', name: 'Tactical Reload', classId: C, tier: 'Common', starter: 1, archetype: 'core', cost: 0, tags: ['Ammo'], targeting: 'self', sockets: 1, effects: [reload(), guard(2)] },
  { id: 'm_permafrost_bolts', name: 'Permafrost Bolts', classId: C, tier: 'Common', starter: 1, archetype: 'freeze', cost: 1, tags: ['Attack', 'Projectile', 'Cold'], targeting: 'enemy', sockets: 1, effects: [dmg(6, 'Cold'), buildup('freeze', 20)] },
  { id: 'm_galvanic_shards', name: 'Galvanic Shards', classId: C, tier: 'Common', archetype: 'shock', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Lightning'], targeting: 'enemy', sockets: 1, effects: [dmg(3, 'Lightning', { hits: 3 })] },
  { id: 'm_rapid_shot', name: 'Rapid Shot', classId: C, tier: 'Common', archetype: 'core', cost: 1, ammoCost: 2, tags: ['Attack', 'Projectile', 'Ammo', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(5, 'Physical', { hits: 3 })] },
  { id: 'm_flash_grenade', name: 'Flash Grenade', classId: C, tier: 'Common', archetype: 'shock', cost: 1, tags: ['Attack', 'AoE', 'Physical'], targeting: 'all', weaponSet: 2, sockets: 1, effects: [dmg(4, 'Physical', { to: 'all' }), buildup('stun', 25, { to: 'all' })] },
  { id: 'm_dagger_toss', name: 'Dagger Toss', classId: C, tier: 'Common', archetype: 'shock', cost: 0, tags: ['Attack', 'Projectile', 'Physical', 'Sly'], targeting: 'enemy', sockets: 1, effects: [dmg(4, 'Physical')] },
  { id: 'm_tumble', name: 'Tumble', classId: C, tier: 'Common', archetype: 'freeze', cost: 1, tags: ['Guard', 'Movement'], targeting: 'self', sockets: 1, effects: [guard(6), draw(1, { when: 'first_card' })] },
  { id: 'm_frost_snare', name: 'Frost Snare', classId: C, tier: 'Common', archetype: 'freeze', cost: 1, tags: ['Attack', 'Cold'], targeting: 'enemy', weaponSet: 2, sockets: 1, effects: [dmg(3, 'Cold'), buildup('freeze', 35)] },
  { id: 'm_stormcaller_bolt', name: 'Stormcaller Bolt', classId: C, tier: 'Common', archetype: 'shock', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Lightning'], targeting: 'enemy', weaponSet: 1, sockets: 1, effects: [dmg(6, 'Lightning'), buildup('electrocute', 20)] },
  { id: 'm_scavenge', name: 'Scavenge', classId: C, tier: 'Common', archetype: 'core', cost: 0, tags: ['Ammo'], targeting: 'self', sockets: 1, effects: [ammo(1), draw(1)] },
  // ---- Uncommon (12)
  { id: 'm_glacial_bolt', name: 'Glacial Bolt', classId: C, tier: 'Uncommon', archetype: 'freeze', cost: 2, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Cold'], targeting: 'enemy', weaponSet: 1, sockets: 2, effects: [dmg(18, 'Cold')] },
  { id: 'm_fragmentation_rounds', name: 'Fragmentation Rounds', classId: C, tier: 'Uncommon', archetype: 'freeze', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Physical'], targeting: 'enemy', sockets: 1, effects: [dmg(10, 'Physical', { bonus: { when: 'target_frozen', more: 120 } })] },
  { id: 'm_plasma_blast', name: 'Plasma Blast', classId: C, tier: 'Uncommon', archetype: 'shock', cost: 2, ammoCost: 2, tags: ['Attack', 'Projectile', 'Ammo', 'Lightning'], targeting: 'enemy', weaponSet: 1, sockets: 2, effects: [dmg(25, 'Lightning')] },
  { id: 'm_explosive_grenade', name: 'Explosive Grenade', classId: C, tier: 'Uncommon', archetype: 'core', cost: 2, tags: ['Attack', 'AoE', 'Fire'], targeting: 'all', weaponSet: 2, sockets: 1, effects: [dmg(14, 'Fire', { to: 'all' })] },
  { id: 'm_gas_grenade', name: 'Gas Grenade', classId: C, tier: 'Uncommon', archetype: 'core', cost: 1, tags: ['Attack', 'AoE', 'Chaos'], targeting: 'all', weaponSet: 2, sockets: 1, effects: [dot('poison', 3, 3, { to: 'all' })] },
  { id: 'm_ambush', name: 'Ambush', classId: C, tier: 'Uncommon', archetype: 'shock', cost: 1, tags: ['Attack', 'Strike', 'Melee', 'Physical', 'Sly'], targeting: 'enemy', baseCrit: 30, sockets: 1, effects: [dmg(11, 'Physical')] },
  { id: 'm_emergency_reload', name: 'Emergency Reload', classId: C, tier: 'Uncommon', archetype: 'core', cost: 0, tags: ['Ammo'], targeting: 'self', sockets: 1, effects: [reload(), draw(1)] },
  { id: 'm_shockburst_rounds', name: 'Shockburst Rounds', classId: C, tier: 'Uncommon', archetype: 'shock', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Lightning'], targeting: 'enemy', sockets: 1, effects: [dmg(5, 'Lightning', { hits: 2, bonus: { when: 'target_electrocuted', more: 150 } }), buildup('electrocute', 10)] },
  { id: 'm_smoke_screen', name: 'Smoke Screen', classId: C, tier: 'Uncommon', archetype: 'shock', cost: 1, tags: ['Guard', 'Movement'], targeting: 'all', sockets: 1, effects: [evasion(1), guard(3), status('weak', 1, 1, { to: 'all' })] },
  { id: 'm_high_velocity_rounds', name: 'High Velocity Rounds', classId: C, tier: 'Uncommon', archetype: 'core', cost: 1, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Physical'], targeting: 'enemy', weaponSet: 1, sockets: 1, effects: [breakArmor(4), dmg(10, 'Physical'), status('vulnerable', 1, 1, { when: 'target_broken' })] },
  { id: 'm_adrenaline', name: 'Adrenaline', classId: C, tier: 'Uncommon', archetype: 'shock', cost: 0, tags: ['Movement'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [energy(1), draw(2)] },
  { id: 'm_hailstorm_rounds', name: 'Hailstorm Rounds', classId: C, tier: 'Uncommon', archetype: 'freeze', cost: 2, ammoCost: 2, tags: ['Attack', 'Projectile', 'Ammo', 'AoE', 'Cold'], targeting: 'all', sockets: 1, effects: [dmg(12, 'Cold', { to: 'all' }), buildup('freeze', 12, { to: 'all' })] },
  // ---- Rare (6)
  { id: 'm_siege_cascade', name: 'Siege Cascade', classId: C, tier: 'Rare', archetype: 'core', cost: 3, ammoCost: 3, tags: ['Attack', 'Projectile', 'Ammo', 'AoE', 'Fire'], targeting: 'all', sockets: 1, effects: [dmg(10, 'Fire', { to: 'all', hits: 3 })] },
  { id: 'm_deadeye_mark', name: 'Deadeye Mark', classId: C, tier: 'Rare', archetype: 'core', cost: 1, tags: ['Curse', 'Physical'], targeting: 'enemy', keywords: ['Exhaust'], sockets: 1, effects: [status('vulnerable', 1, 4), selfBuff('focus', 30, -1)] },
  { id: 'm_thunder_cluster', name: 'Thunder Cluster', classId: C, tier: 'Rare', archetype: 'shock', cost: 2, tags: ['Attack', 'AoE', 'Lightning'], targeting: 'all', weaponSet: 2, sockets: 2, effects: [dmg(6, 'Lightning', { to: 'all', hits: 3 })] },
  { id: 'm_shattering_volley', name: 'Shattering Volley', classId: C, tier: 'Rare', archetype: 'freeze', cost: 2, ammoCost: 2, tags: ['Attack', 'Projectile', 'Ammo', 'Cold'], targeting: 'enemy', sockets: 1, effects: [dmg(11, 'Cold', { hits: 2, bonus: { when: 'target_frozen', more: 80 } }), buildup('freeze', 15)] },
  { id: 'm_executioners_bolt', name: "Executioner's Bolt", classId: C, tier: 'Rare', archetype: 'shock', cost: 2, ammoCost: 1, tags: ['Attack', 'Projectile', 'Ammo', 'Physical', 'Sly'], targeting: 'enemy', weaponSet: 1, baseCrit: 20, sockets: 2, effects: [dmg(22, 'Physical', { bonus: { when: 'target_low_hp', more: 60 } })] },
  { id: 'm_overclock', name: 'Overclock', classId: C, tier: 'Rare', archetype: 'shock', cost: 1, tags: ['Ammo'], targeting: 'self', keywords: ['Exhaust'], sockets: 1, effects: [reload(), selfBuff('fury', 25, -1), draw(1)] },
];
