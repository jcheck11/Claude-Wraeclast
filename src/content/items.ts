import type { AffixDef, ItemDef, Tag } from '../engine/types';
import { buildup, doom, draw, energy, es, evasion, guard, heal, mods, selfBuff, trig, dmg, dot, ammo, status, companion } from './dsl';

const m = (id: string, ...e: Parameters<typeof mods>[1][]) => mods(`item:${id}`, ...e);

/** 16 equipment bases. */
export const ITEM_BASES: ItemDef[] = [
  { id: 'b_greathammer', name: 'Forge Greathammer', slot: 'weapon', unique: false, classId: 'titan', modifiers: m('b_greathammer', ['damage', 'flat', 1, ['Melee']], ['stunBuildup', 'increased', 10]), triggers: [], description: '+1 Melee damage, 10% increased Stun Buildup' },
  { id: 'b_bone_wand', name: 'Bone Wand', slot: 'weapon', unique: false, classId: 'necromancer', modifiers: m('b_bone_wand', ['damage', 'flat', 1, ['Spell']], ['companionDamage', 'flat', 1]), triggers: [], description: '+1 Spell damage, +1 Companion damage' },
  { id: 'b_crossbow', name: 'Siege Crossbow', slot: 'weapon', unique: false, classId: 'mercenary', modifiers: m('b_crossbow', ['damage', 'flat', 1, ['Projectile']], ['critChance', 'flat', 4]), triggers: [], description: '+1 Projectile damage, +4% Crit Chance' },
  { id: 'b_plate_mail', name: 'Full Plate', slot: 'armor', unique: false, modifiers: m('b_plate_mail', ['armor', 'flat', 6]), triggers: [], description: '+6 Armor' },
  { id: 'b_silk_robe', name: 'Votive Raiment', slot: 'armor', unique: false, modifiers: m('b_silk_robe', ['maxEs', 'flat', 8]), triggers: [], description: '+8 Max Energy Shield' },
  { id: 'b_leather_vest', name: 'Wayfarer Leathers', slot: 'armor', unique: false, modifiers: m('b_leather_vest', ['armor', 'flat', 2]), triggers: [trig('b_leather_vest', 'combat_start', [evasion(1)])], description: '+2 Armor. Start combat with 1 Evasion Charge' },
  { id: 'b_lapis_amulet', name: 'Lapis Amulet', slot: 'amulet', unique: false, modifiers: m('b_lapis_amulet', ['maxSpirit', 'flat', 10]), triggers: [], description: '+10 Max Spirit' },
  { id: 'b_amber_amulet', name: 'Amber Amulet', slot: 'amulet', unique: false, modifiers: m('b_amber_amulet', ['maxHp', 'flat', 8]), triggers: [], description: '+8 Max HP' },
  { id: 'b_iron_ring', name: 'Iron Ring', slot: 'ring', unique: false, modifiers: m('b_iron_ring', ['damage', 'increased', 8]), triggers: [], description: '8% increased damage' },
  { id: 'b_prismatic_ring', name: 'Prismatic Ring', slot: 'ring', unique: false, modifiers: m('b_prismatic_ring', ['resElemental', 'flat', 12]), triggers: [], description: '+12% Elemental Resistance' },
  { id: 'b_life_flask', name: 'Greater Life Flask', slot: 'life_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 30, effects: [heal(14)] }, description: 'Restores 14 HP' },
  { id: 'b_seething_flask', name: 'Seething Life Flask', slot: 'life_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 20, effects: [heal(8)] }, description: 'Restores 8 HP. Costs fewer charges' },
  { id: 'b_granite_flask', name: 'Granite Flask', slot: 'utility_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 30, effects: [selfBuff('fortify', 20, 1)] }, description: '+20 Armor this turn' },
  { id: 'b_quicksilver_flask', name: 'Quicksilver Flask', slot: 'utility_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 40, effects: [energy(1)] }, description: 'Gain 1 Energy' },
  { id: 'b_diamond_flask', name: 'Catalyst Flask', slot: 'utility_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 30, effects: [selfBuff('focus', 40, 1)] }, description: '40% increased Ailment Buildup this turn' },
  { id: 'b_staunching_flask', name: 'Staunching Flask', slot: 'utility_flask', unique: false, modifiers: [], triggers: [], flask: { charges: 60, perUse: 25, effects: [{ kind: 'cure' }, { kind: 'cure' }, guard(6)] }, description: 'Cures Bleed and Poison, gain 6 Guard' },
];

/** 15 build-around uniques: 5 from run 1, 5 + 5 through the Atlas Archive. */
export const UNIQUES: ItemDef[] = [
  { id: 'u_trephina', name: "Mjolna's Verdict", slot: 'weapon', unique: true, modifiers: m('u_trephina', ['stunBuildup', 'increased', 35], ['damage', 'more', 25, { condition: 'target_stunned' }]), triggers: [], description: '35% increased Stun Buildup. 25% More damage against Heavy Stunned enemies' },
  { id: 'u_bramblejack', name: 'Briarheart Carapace', slot: 'armor', unique: true, modifiers: m('u_bramblejack', ['armor', 'flat', 5]), triggers: [trig('u_bramblejack', 'combat_start', [selfBuff('thorns', 5, -1)])], description: '+5 Armor. Attackers take 5 Physical damage' },
  { id: 'u_everflow', name: 'The Unspent Hour', slot: 'amulet', unique: true, modifiers: [], triggers: [trig('u_everflow', 'turn_start', [energy(1)], { every: 3 })], description: 'Gain 1 Energy every 3rd turn' },
  { id: 'u_blackheart', name: 'Mirewitch Band', slot: 'ring', unique: true, modifiers: m('u_blackheart', ['damage', 'increased', 15, ['Chaos']], ['doom', 'increased', 20]), triggers: [trig('u_blackheart', 'on_kill', [heal(2)])], description: '15% increased Chaos damage, 20% increased Doom. Heal 2 HP on kill' },
  { id: 'u_bloodrite', name: 'Bloodrite Phial', slot: 'life_flask', unique: true, modifiers: [], triggers: [], flask: { charges: 60, perUse: 30, effects: [heal(10), selfBuff('might', 2, 2)] }, description: 'Restores 10 HP and grants +2 damage per hit for 2 turns' },
  // pool_1
  { id: 'u_frostbreath', name: "Winter's Tithe", slot: 'weapon', unique: true, archiveId: 'pool_1', modifiers: m('u_frostbreath', ['damage', 'more', 30, { condition: 'target_frozen' }], ['freezeBuildup', 'increased', 25]), triggers: [], description: '25% increased Freeze Buildup. 30% More damage against Frozen enemies' },
  { id: 'u_stormveil', name: 'Stormveil Mantle', slot: 'armor', unique: true, archiveId: 'pool_1', modifiers: m('u_stormveil', ['maxEs', 'flat', 6], ['electrocuteBuildup', 'increased', 25]), triggers: [trig('u_stormveil', 'on_electrocute', [draw(1), guard(4)])], description: '+6 Max ES, 25% increased Electrocute Buildup. Electrocuting draws 1 card and grants 4 Guard' },
  { id: 'u_boneclock', name: 'Bone Reliquary', slot: 'amulet', unique: true, archiveId: 'pool_1', modifiers: m('u_boneclock', ['companionDamage', 'flat', 3], ['companionHp', 'increased', 30]), triggers: [trig('u_boneclock', 'turn_start', [companion('heal', 3)])], description: 'Companion has +3 damage, 30% increased HP and heals 3 each turn' },
  { id: 'u_redhand', name: 'Red-Handed Loop', slot: 'ring', unique: true, archiveId: 'pool_1', modifiers: m('u_redhand', ['bleedDamage', 'increased', 40]), triggers: [trig('u_redhand', 'on_crit', [dot('bleed', 3, 2)])], description: '40% increased Bleed damage. Critical Hits inflict Bleed' },
  { id: 'u_quakewater', name: 'Quakewater Draught', slot: 'utility_flask', unique: true, archiveId: 'pool_1', modifiers: [], triggers: [], flask: { charges: 60, perUse: 40, effects: [buildup('stun', 25, { to: 'all' }), selfBuff('fortify', 8, 1)] }, description: 'Builds 25% Stun on all enemies and grants +8 Armor this turn' },
  // pool_2
  { id: 'u_quillrain', name: 'Endless Volley', slot: 'weapon', unique: true, archiveId: 'pool_2', modifiers: m('u_quillrain', ['maxAmmo', 'flat', 2], ['damage', 'more', -10]), triggers: [trig('u_quillrain', 'turn_start', [ammo(1)]), trig('u_quillrain:card', 'on_card', [dmg(2, 'Physical', { to: 'random' })], { tags: ['Projectile', 'Physical'] })], description: '+2 Max Ammo, 1 extra Ammo each turn. Every card also fires a 2 damage bolt. 10% Less damage' },
  { id: 'u_shavronne', name: 'Pale Vestments', slot: 'armor', unique: true, archiveId: 'pool_2', modifiers: m('u_shavronne', ['maxEs', 'increased', 40], ['maxHp', 'flat', -8]), triggers: [trig('u_shavronne', 'turn_start', [es(2)])], description: '40% increased Max ES, gain 2 ES each turn. -8 Max HP' },
  { id: 'u_doomsayer', name: 'Doomsayer Pendant', slot: 'amulet', unique: true, archiveId: 'pool_2', modifiers: [], triggers: [trig('u_doomsayer', 'on_spell', [doom(2, { to: 'random' })], { tags: ['Chaos', 'Curse'] })], description: 'Casting a Spell applies 2 Doom to a random enemy' },
  { id: 'u_berek', name: "Rime's Respite", slot: 'ring', unique: true, archiveId: 'pool_2', modifiers: m('u_berek', ['elementalDamage', 'increased', 15]), triggers: [trig('u_berek', 'on_freeze', [heal(3), energy(1)], { oncePerTurn: true })], description: '15% increased Elemental damage. Freezing an enemy restores 3 HP and 1 Energy (once per turn)' },
  { id: 'u_witchfire', name: 'Witchfire Brew', slot: 'utility_flask', unique: true, archiveId: 'pool_2', modifiers: [], triggers: [], flask: { charges: 60, perUse: 30, effects: [dot('ignite', 4, 3, { to: 'all' }), status('vulnerable', 1, 1, { to: 'all' })] }, description: 'Ignites all enemies for 4 over 3 turns and applies 1 Vulnerable' },
];

const card = (id: string, name: string, slot: 'prefix' | 'suffix', stat: string, op: AffixDef['op'], range: [number, number], text: string, o: { anyTags?: Tag[]; needsDamage?: boolean } = {}): AffixDef => ({ id, name, slot, target: 'card', stat, op, range, text, ...o });
const gear = (id: string, name: string, slot: 'prefix' | 'suffix', stat: string, op: AffixDef['op'], range: [number, number], text: string): AffixDef => ({ id, name, slot, target: 'gear', stat, op, range, text });
const fl = (id: string, name: string, slot: 'prefix' | 'suffix', stat: string, op: AffixDef['op'], range: [number, number], text: string): AffixDef => ({ id, name, slot, target: 'flask', stat, op, range, text });

/** `#` in text is replaced with the rolled value. */
export const AFFIXES: AffixDef[] = [
  // Cards
  card('c_heated', 'Honed', 'prefix', 'damage', 'flat', [2, 3], '+# damage', { needsDamage: true }),
  card('c_cruel', 'Cruel', 'prefix', 'damage', 'increased', [18, 30], '#% increased damage', { needsDamage: true }),
  card('c_brutal', 'Bludgeoning', 'prefix', 'stunBuildup', 'increased', [25, 45], '#% increased Stun Buildup', { anyTags: ['Physical', 'Slam'], needsDamage: true }),
  card('c_glacial', 'Glacial', 'prefix', 'freezeBuildup', 'increased', [25, 45], '#% increased Freeze Buildup', { anyTags: ['Cold'], needsDamage: true }),
  card('c_charged', 'Charged', 'prefix', 'electrocuteBuildup', 'increased', [25, 45], '#% increased Electrocute Buildup', { anyTags: ['Lightning'], needsDamage: true }),
  card('c_stalwart', 'Stalwart', 'prefix', 'guard', 'flat', [2, 3], '+# Guard from this card', { anyTags: ['Guard'] }),
  card('c_vampiric', 'Sanguine', 'prefix', 'onPlayHeal', 'flat', [1, 1], 'Heal # HP when played'),
  card('c_shielding', 'Shielding', 'prefix', 'onPlayGuard', 'flat', [2, 3], 'Gain # Guard when played'),
  card('c_warding', 'Warding', 'prefix', 'onPlayEs', 'flat', [1, 2], 'Gain # Energy Shield when played'),
  card('c_of_rending', 'of Rending', 'suffix', 'critChance', 'flat', [10, 18], '+#% Crit Chance', { needsDamage: true }),
  card('c_of_ruin', 'of Ruin', 'suffix', 'critMult', 'flat', [25, 45], '+#% Crit Multiplier', { needsDamage: true }),
  card('c_of_dread', 'of Dread', 'suffix', 'onPlayDoom', 'flat', [1, 3], 'Applies # Doom to targets', { needsDamage: true }),
  card('c_of_fortune', 'of Fortune', 'suffix', 'onPlayFlask', 'flat', [3, 5], 'Gain # Flask Charges when played'),
  card('c_of_the_first', 'of the Vanguard', 'suffix', 'firstPlayDiscount', 'flat', [1, 1], 'Costs # less the first time each combat'),
  card('c_of_insight', 'of Insight', 'suffix', 'onPlayDrawFirst', 'flat', [1, 1], 'Draws # the first time each combat'),
  // Gear
  gear('g_sturdy', 'Sturdy', 'prefix', 'armor', 'flat', [2, 4], '+# Armor'),
  gear('g_healthy', 'Healthy', 'prefix', 'maxHp', 'flat', [4, 8], '+# Max HP'),
  gear('g_glimmering', 'Glimmering', 'prefix', 'maxEs', 'flat', [3, 6], '+# Max Energy Shield'),
  gear('g_vicious', 'Vicious', 'prefix', 'damage', 'increased', [6, 12], '#% increased damage'),
  gear('g_fortified', 'Fortified', 'prefix', 'guard', 'increased', [6, 12], '#% increased Guard'),
  gear('g_of_warding', 'of Warding', 'suffix', 'resElemental', 'flat', [6, 12], '+#% Elemental Resistance'),
  gear('g_of_balance', 'of the Void', 'suffix', 'resChaos', 'flat', [8, 16], '+#% Chaos Resistance'),
  gear('g_of_puncturing', 'of Puncturing', 'suffix', 'critChance', 'flat', [3, 6], '+#% Crit Chance'),
  gear('g_of_ailments', 'of Affliction', 'suffix', 'allBuildup', 'increased', [8, 15], '#% increased Ailment Buildup'),
  gear('g_of_spirit', 'of the Aether', 'suffix', 'maxSpirit', 'flat', [5, 10], '+# Max Spirit'),
  // Flasks
  fl('f_ample', 'Ample', 'prefix', 'flaskMaxCharges', 'flat', [15, 25], '+# Max Charges'),
  fl('f_potent', 'Potent', 'prefix', 'flaskSelfEffect', 'increased', [20, 35], '#% increased effect'),
  fl('f_of_thrift', 'of Thrift', 'suffix', 'flaskCostLess', 'flat', [4, 8], '-# Charges per use'),
  fl('f_of_plates', 'of Plates', 'suffix', 'flaskGuard', 'flat', [3, 5], 'Gain # Guard on use'),
];
