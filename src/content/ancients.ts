import type { AncientDef, PickupEffect, RelicDef, Trigger } from '../engine/types';
import { draw, energy, es, evasion, guard, heal, mods, selfBuff, selfDamage, trig, ammo } from './dsl';

type Entry = Parameters<typeof mods>[1];
const relic = (id: string, name: string, upside: string, downside: string, entries: Entry[], x: { triggers?: Trigger[]; onPickup?: PickupEffect[] } = {}): RelicDef => ({
  id, name, upside, downside, modifiers: mods(`relic:${id}`, ...entries), triggers: x.triggers ?? [], ...(x.onPickup ? { onPickup: x.onPickup } : {}),
});

/** 6 Ancients x 3 tradeoff blessings (18 total). */
export const ANCIENTS: AncientDef[] = [
  { id: 'a_ogham_mother', name: 'The Ogham Mother', act: 1, epithet: 'She Who Is Carved', intro: 'A standing stone turns its face toward you. Moss parts around a mouth that has not spoken in an age. "Take. But the stone remembers the weight of what is taken."', blessings: [
    relic('r_corroded_heart', 'Corroded Heart', '+1 Max Energy', 'Start every combat with 2 Corroded cards in your draw pile', [['maxEnergy', 'flat', 1]], { triggers: [trig('r_corroded_heart', 'combat_start', [{ kind: 'add_card', cardId: 'z_corroded', count: 2, pile: 'draw' }])] }),
    relic('r_mossbound_idol', 'Mossbound Idol', '+14 Max HP and heal 4 HP after every combat', 'Draw 1 fewer card on the first turn of combat', [['maxHp', 'flat', 14], ['firstTurnDrawLess', 'flat', 1]], { triggers: [trig('r_mossbound_idol', 'on_combat_win', [heal(4)])] }),
    relic('r_weeping_rune', 'Weeping Rune', '25% increased damage', 'You take 1 damage at the start of every turn', [['damage', 'increased', 25]], { triggers: [trig('r_weeping_rune', 'turn_start', [selfDamage(1)])] }),
  ] },
  { id: 'a_drowned_king', name: 'The Drowned King', act: 1, epithet: 'Lord of the Low Tide', intro: 'He sits in water up to his crown, and does not seem to mind. "I had a kingdom of dry land once. Ask me what I would trade for it."', blessings: [
    relic('r_tidal_crown', 'Tidal Crown', 'Start every combat with 12 Guard and 1 Evasion Charge', '8% Less damage', [['damage', 'more', -8]], { triggers: [trig('r_tidal_crown', 'turn_start', [guard(12), evasion(1)], { onTurn: 1 })] }),
    relic('r_salted_purse', 'Salted Purse', 'Gain 120 Gold and 2 random Currency Orbs', "Gain Exile's Burden, a Curse", [], { onPickup: [{ kind: 'gold', amount: 120 }, { kind: 'random_currency', amount: 2 }, { kind: 'card', cardId: 'z_curse_burden' }] }),
    relic('r_barnacled_sigil', 'Barnacled Sigil', '+25 Max Spirit and 20% increased Ailment Buildup', '-6 Max HP', [['maxSpirit', 'flat', 25], ['allBuildup', 'increased', 20], ['maxHp', 'flat', -6]]),
  ] },
  { id: 'a_cinder_prophet', name: 'The Cinder Prophet', act: 2, epithet: 'Tongue of the Last Fire', intro: 'The voice comes from inside the coals. "Everything you carry is fuel. I only ask which part you would like to burn first."', blessings: [
    relic('r_burning_tongue', 'Burning Tongue', 'Draw 1 additional card each turn', '-15% to all Resistances', [['drawPerTurn', 'flat', 1], ['resElemental', 'flat', -15], ['resChaos', 'flat', -15]]),
    relic('r_ember_covenant', 'Ember Covenant', '40% increased Ignite, Bleed and Poison damage; gain 3 Guard whenever an enemy dies', '10% Less hit damage', [['igniteDamage', 'increased', 40], ['bleedDamage', 'increased', 40], ['poisonDamage', 'increased', 40], ['damage', 'more', -10]], { triggers: [trig('r_ember_covenant', 'on_kill', [guard(3)])] }),
    relic('r_phoenix_ash', 'Phoenix Ash', 'Remove 2 starter cards and gain a random Rare Skill Card', 'Lose 12% of your current HP', [], { onPickup: [{ kind: 'remove_card', pool: 'starter' }, { kind: 'remove_card', pool: 'starter' }, { kind: 'random_card', tier: 'Rare' }, { kind: 'hp_pct', amount: -12 }] }),
  ] },
  { id: 'a_iron_midwife', name: 'The Iron Midwife', act: 2, epithet: 'Mother of Engines', intro: 'She measures your arm, your reach, the width of your shoulders. "Stand still. This part always hurts. It is how you know it took."', blessings: [
    relic('r_piston_heart', 'Piston Heart', '+1 Energy and +1 Ammo on odd turns', 'Your Guard cards grant 12% Less Guard', [['guard', 'more', -12]], { triggers: [1, 3, 5, 7, 9, 11].map((t) => trig(`r_piston_heart:${t}`, 'turn_start', [energy(1), ammo(1)], { onTurn: t })) }),
    relic('r_riveted_skin', 'Riveted Skin', '+8 Armor and retain 20% of Guard between turns', 'Campfire Rest heals 10% less', [['armor', 'flat', 8], ['guardRetain', 'flat', 20], ['restHeal', 'flat', -10]]),
    relic('r_spare_parts', 'Spare Parts', "Gain 2 Jeweller's Orbs and a random Support Gem", 'Gain Lingering Dread, a Curse', [], { onPickup: [{ kind: 'currency', orb: 'jeweller', amount: 2 }, { kind: 'support' }, { kind: 'card', cardId: 'z_curse_dread' }] }),
  ] },
  { id: 'a_blood_vizier', name: 'The Blood Vizier', act: 3, epithet: 'Keeper of the Final Ledger', intro: 'He dips a gold nib in something that is not ink. "The Queen permits one amendment. The cost has already been entered on your line."', blessings: [
    relic('r_vaal_contract', 'Vaal Contract', '30% More damage', 'Lose 2 HP at the start of every turn', [['damage', 'more', 30]], { triggers: [trig('r_vaal_contract', 'turn_start', [selfDamage(2)])] }),
    relic('r_gilded_chalice', 'Gilded Chalice', 'Heal 40% of Max HP now and 8 HP after every combat', 'Kills restore 5 fewer Flask Charges', [['flaskOnKill', 'flat', -5]], { onPickup: [{ kind: 'hp_pct', amount: 40 }], triggers: [trig('r_gilded_chalice', 'on_combat_win', [heal(8)])] }),
    relic('r_sun_ledger', 'Sun Ledger', '+1 Max Energy', '-15 Max HP', [['maxEnergy', 'flat', 1], ['maxHp', 'flat', -15]]),
  ] },
  { id: 'a_last_mason', name: 'The Last Mason', act: 3, epithet: 'Who Builds the Fall', intro: 'He is laying a course of bricks across open air. "Mind the step. There is one, I am almost certain, and you are welcome to it."', blessings: [
    relic('r_keystone_shard', 'Keystone Shard', 'Gain 3 Passive Points', 'Take 10% more damage', [['damageTaken', 'more', 10]], { onPickup: [{ kind: 'passive_points', amount: 3 }] }),
    relic('r_plumb_line', 'Plumb Line', 'Start every combat with +3 damage per hit for 3 turns', 'Start every combat with no Evasion and Dodge Roll disabled on turn 1', [['noDodgeTurn1', 'flat', 1]], { triggers: [trig('r_plumb_line', 'combat_start', [selfBuff('might', 3, 3)])] }),
    relic('r_mortar_of_souls', 'Mortar of Souls', '+16 Max Energy Shield and gain 2 ES each turn', 'Draw 1 fewer card on the first turn of combat', [['maxEs', 'flat', 16], ['firstTurnDrawLess', 'flat', 1]], { triggers: [trig('r_mortar_of_souls', 'turn_start', [es(2)])] }),
  ] },
];

/** Relics granted only by completing Quest Cards. */
export const QUEST_RELICS: RelicDef[] = [
  relic('r_veil_of_vigil', 'Veil of the Vigil', '+12 Max Energy Shield. Draw 1 extra card on turn 1', 'Consumes its Quest Card', [['maxEs', 'flat', 12]], { triggers: [trig('r_veil_of_vigil', 'turn_start', [draw(1)], { onTurn: 1 })] }),
  relic('r_hunters_trophy', "Hunter's Trophy", '15% More damage to full-HP targets, 10% increased damage and +6 Max HP', 'Consumes its Quest Card', [['damage', 'more', 15, { condition: 'target_full_hp' }], ['damage', 'increased', 10], ['maxHp', 'flat', 6]]),
];

export const RELICS: RelicDef[] = [...ANCIENTS.flatMap((a) => a.blessings), ...QUEST_RELICS];
