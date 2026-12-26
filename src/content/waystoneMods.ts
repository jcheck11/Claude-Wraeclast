import type { WaystoneModDef, WaystoneStat } from '../engine/types';

const wm = (id: string, name: string, slot: 'prefix' | 'suffix', stat: WaystoneStat, value: number, shardBonus: number, description: string): WaystoneModDef => ({ id, name, slot, stat, value, shardBonus, description });

/** 18 Run Map Modifiers: 9 prefixes, 9 suffixes (Section 3.3). */
export const WAYSTONE_MODS: WaystoneModDef[] = [
  wm('mod_extra_fire', 'Burning', 'prefix', 'extraFire', 18, 10, 'Enemies deal 18% of Physical damage as extra Fire.'),
  wm('mod_extra_cold', 'Freezing', 'prefix', 'extraCold', 18, 10, 'Enemies deal 18% of Physical damage as extra Cold.'),
  wm('mod_extra_light', 'Shocking', 'prefix', 'extraLightning', 18, 10, 'Enemies deal 18% of Physical damage as extra Lightning.'),
  wm('mod_ailment_thresh', 'Unstoppable', 'prefix', 'ailmentThreshold', 35, 12, 'Enemies have 35% more Ailment Threshold.'),
  wm('mod_enemy_es', 'Wardens', 'prefix', 'enemyEsPct', 20, 12, 'Enemies start combat with Energy Shield equal to 20% of Max HP.'),
  wm('mod_enemy_armor', 'Armored', 'prefix', 'enemyArmor', 15, 10, 'Enemies gain 15 Armor.'),
  wm('mod_enemy_res', 'Elemental Equilibrium', 'prefix', 'enemyRes', 25, 12, 'Enemies gain 25% Elemental and Chaos Resistance.'),
  wm('mod_boss_guard', 'Fortified Lords', 'prefix', 'eliteBossGuard', 10, 15, 'Elites and Bosses gain 10 Guard at the start of every turn.'),
  wm('mod_enrage', 'Bloodlust', 'prefix', 'enrage', 25, 12, 'Enemies deal 25% More damage when below 40% HP.'),
  wm('mod_less_flask', 'Drought', 'suffix', 'lessFlaskCharges', 5, 10, 'Kills restore 10 Flask Charges instead of 15.'),
  wm('mod_less_heal', 'Smothering', 'suffix', 'lessRest', 10, 10, 'Campfire Rest heals 20% of Max HP instead of 30%.'),
  wm('mod_afflict_start', 'Cursed Ground', 'suffix', 'startAfflicted', 1, 15, 'Start every combat with 1 random card Mana Siphoned (+1 Energy).'),
  wm('mod_volatile_elites', 'Volatile', 'suffix', 'volatileElites', 6, 12, 'Slaying an Elite deals 6 Fire damage to you.'),
  wm('mod_less_guard', 'Vulnerability', 'suffix', 'lessGuard', 15, 15, 'You gain 15% Less Guard from Skill Cards.'),
  wm('mod_spirit_tax', 'Oppressive Aura', 'suffix', 'spiritTax', 15, 15, '-15 Max Spirit for the run.'),
  wm('mod_merchant_tax', 'Scarcity', 'suffix', 'merchantTax', 25, 10, 'Merchant prices are 25% higher.'),
  wm('mod_dodge_tax', 'Heavy Ground', 'suffix', 'dodgeTax', 1, 12, 'Dodge Roll can only be used once every 2 turns.'),
  wm('mod_double_afflict', 'Hexproof Foes', 'suffix', 'extraAffliction', 1, 15, 'Enemy Card Afflictions apply to 1 additional card.'),
];
