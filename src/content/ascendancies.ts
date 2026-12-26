import type { AscendancyDef } from '../engine/types';
import { energy, evasion, mods, trig, status, guard } from './dsl';

const m = (id: string, ...e: Parameters<typeof mods>[1][]) => mods(`ascendancy:${id}`, ...e);

/** 6 Ascendancies x 4 nodes, 2 points each (Section 3.4). */
export const ASCENDANCIES: AscendancyDef[] = [
  { id: 'earthshaker', name: 'Earthshaker', classId: 'titan', theme: 'Slam & Stun Specialist', nodes: [
    { id: 'es_crushing_impacts', name: 'Crushing Impacts', cost: 2, description: 'Melee Attacks gain 30% More Stun Buildup. Enemies above 75% Stun count as Heavy Stunned for damage bonuses.', modifiers: m('es_crushing_impacts', ['stunBuildup', 'more', 30, ['Attack', 'Melee']], ['crushingImpacts', 'flat', 1]), triggers: [] },
    { id: 'es_hulking_form', name: 'Hulking Form', cost: 2, description: 'Minor Passive Nodes have 50% increased effect.', modifiers: m('es_hulking_form', ['minorNodeEffect', 'flat', 50]), triggers: [] },
    { id: 'es_ancestral_aftershock', name: 'Ancestral Aftershock', cost: 2, description: 'Slam cards create an Aftershock dealing 45% of their damage again at end of turn.', modifiers: m('es_ancestral_aftershock', ['aftershockPct', 'flat', 45, ['Slam']]), triggers: [] },
    { id: 'es_mysterious_lineage', name: 'Mysterious Lineage', cost: 2, description: '+20 Max HP and 15% More Armor.', modifiers: m('es_mysterious_lineage', ['maxHp', 'flat', 20], ['armor', 'more', 15]), triggers: [] },
  ] },
  { id: 'warbringer', name: 'Warbringer', classId: 'titan', theme: 'Guard, Armor Break & Thorns', nodes: [
    { id: 'wb_anvils_weight', name: "Anvil's Weight", cost: 2, description: 'Hits reduce target Armor by 4, down to -20.', modifiers: m('wb_anvils_weight', ['armorShred', 'flat', 4]), triggers: [] },
    { id: 'wb_turtle_charm', name: 'Turtle Charm', cost: 2, description: 'Retain up to 40% of unspent Guard between turns. Guard absorbs Chaos damage.', modifiers: m('wb_turtle_charm', ['guardRetain', 'flat', 40], ['guardVsChaos', 'flat', 1]), triggers: [] },
    { id: 'wb_answered_call', name: 'Answered Call', cost: 2, description: 'The first Attack each turn applies 1 Vulnerable to all enemies and grants 4 Guard.', modifiers: [], triggers: [trig('wb_answered_call', 'on_attack', [status('vulnerable', 1, 1, { to: 'all' }), guard(4)], { oncePerTurn: true })] },
    { id: 'wb_imploding_impacts', name: 'Imploding Impacts', cost: 2, description: "When an enemy's Armor drops below 0, deal 8 Physical damage to all enemies (once per enemy per turn).", modifiers: m('wb_imploding_impacts', ['implodingImpacts', 'flat', 8]), triggers: [] },
  ] },
  { id: 'lich', name: 'Lich', classId: 'necromancer', theme: 'Energy Shield, Doom & Chaos Mastery', nodes: [
    { id: 'li_soulless_form', name: 'Soulless Form', cost: 2, description: '25% increased Max Energy Shield. Energy Shield regenerates even after Guard-absorbed hits.', modifiers: m('li_soulless_form', ['maxEs', 'increased', 25], ['soullessForm', 'flat', 1]), triggers: [] },
    { id: 'li_rupture_the_soul', name: 'Rupture the Soul', cost: 2, description: 'Enemies killed while afflicted with Doom explode for 25% of their Max HP as Chaos damage.', modifiers: m('li_rupture_the_soul', ['ruptureSoul', 'flat', 25]), triggers: [] },
    { id: 'li_eternal_life', name: 'Eternal Life', cost: 2, description: 'While you have Energy Shield, self-damage and HP costs cannot lower your HP.', modifiers: m('li_eternal_life', ['eternalLife', 'flat', 1]), triggers: [] },
    { id: 'li_price_of_power', name: 'Price of Power', cost: 2, description: '+1 Energy on turn 1 of every combat. The first Spell each turn deals 30% More damage.', modifiers: m('li_price_of_power', ['firstSpellMore', 'flat', 30]), triggers: [trig('li_price_of_power', 'turn_start', [energy(1)], { onTurn: 1 })] },
  ] },
  { id: 'infernalist', name: 'Infernalist', classId: 'necromancer', theme: 'Minion Combustion & Fire Pact', nodes: [
    { id: 'in_loyal_hellhound', name: 'Loyal Hellhound', cost: 2, description: 'Companion gains 35% Max HP, intercepts 25% of unblocked damage and Ignites for 4 on attack. Summons a Hellhound if you have no companion.', modifiers: m('in_loyal_hellhound', ['companionHp', 'increased', 35], ['hellhound', 'flat', 25]), triggers: [] },
    { id: 'in_pyromantic_pact', name: 'Pyromantic Pact', cost: 2, description: '50% of Non-Fire card damage is converted to Fire. 25% increased Ignite damage.', modifiers: m('in_pyromantic_pact', ['convertToFire', 'flat', 50], ['igniteDamage', 'increased', 25]), triggers: [] },
    { id: 'in_altered_flesh', name: 'Altered Flesh', cost: 2, description: '20% of Cold and Lightning damage taken is taken as Fire instead. +20% Fire Resistance.', modifiers: m('in_altered_flesh', ['alteredFlesh', 'flat', 20], ['resFire', 'flat', 20]), triggers: [] },
    { id: 'in_grinning_immolation', name: 'Grinning Immolation', cost: 2, description: '+25% Crit Chance and +50% Crit Multiplier. Dealing a Crit inflicts 2 Fire damage on you.', modifiers: m('in_grinning_immolation', ['critChance', 'flat', 25], ['critMult', 'flat', 50], ['critSelfFire', 'flat', 2]), triggers: [] },
  ] },
  { id: 'tactician', name: 'Tactician', classId: 'mercenary', theme: 'Ammo Economy, Pin & Shock', nodes: [
    { id: 'ta_right_where', name: 'Right Where We Want Them', cost: 2, description: 'Projectile hits build 35% More Electrocute and Freeze.', modifiers: m('ta_right_where', ['electrocuteBuildup', 'more', 35, ['Projectile']], ['freezeBuildup', 'more', 35, ['Projectile']]), triggers: [] },
    { id: 'ta_solid_plan', name: 'A Solid Plan', cost: 2, description: 'Spirit Reservations cost 30% less Spirit.', modifiers: m('ta_solid_plan', ['spiritCostLess', 'flat', 30]), triggers: [] },
    { id: 'ta_watch_how', name: 'Watch How I Do It', cost: 2, description: 'Reloading grants 1 Energy (once per turn) and draws 1 card.', modifiers: [], triggers: [trig('ta_watch_how:energy', 'on_reload', [energy(1)], { oncePerTurn: true }), trig('ta_watch_how:draw', 'on_reload', [{ kind: 'draw', amount: 1 }])] },
    { id: 'ta_polish', name: 'Polish That Gear', cost: 2, description: 'Start every combat with 2 Evasion Charges. +1 Max Ammo.', modifiers: m('ta_polish', ['maxAmmo', 'flat', 1]), triggers: [trig('ta_polish', 'combat_start', [evasion(2)])] },
  ] },
  { id: 'witchhunter', name: 'Witchhunter', classId: 'mercenary', theme: 'Boss Execution, Sly Burst & Ward', nodes: [
    { id: 'wh_pitiless_killer', name: 'Pitiless Killer', cost: 2, description: 'Attacks cull normal enemies below 20% HP, Elites and Bosses below 12%.', modifiers: m('wh_pitiless_killer', ['cullNormal', 'flat', 20, ['Attack']], ['cullTough', 'flat', 12, ['Attack']]), triggers: [] },
    { id: 'wh_zealous_inquisition', name: 'Zealous Inquisition', cost: 2, description: '30% chance on enemy death (100% for Elites) to detonate for 20% of its Max HP as Physical damage.', modifiers: m('wh_zealous_inquisition', ['zealousInquisition', 'flat', 20]), triggers: [] },
    { id: 'wh_sorcery_ward', name: 'Sorcery Ward', cost: 2, description: 'Start every combat with 15 Elemental Guard, regenerating 5 each turn.', modifiers: m('wh_sorcery_ward', ['elementalWard', 'flat', 15], ['elementalWardRegen', 'flat', 5]), triggers: [] },
    { id: 'wh_judge_jury', name: 'Judge, Jury, and Executioner', cost: 2, description: 'The first card each turn deals 40% More damage against full-HP or Boss targets.', modifiers: m('wh_judge_jury', ['judgeJury', 'flat', 40]), triggers: [] },
  ] },
];
