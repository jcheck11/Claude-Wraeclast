import type { ClassId, Modifier, PassiveNodeDef, Tag, Trigger } from '../engine/types';
import { draw, evasion, guard, heal, mods, trig } from './dsl';

/**
 * 84-node radial web (Section 4.3), laid out in polar coordinates:
 *   3 origins (r110), 12 inner minors (r140), 30 mid (r240: 18 minor + 12 notable),
 *   33 outer (r350: 21 minor + 12 notable), 6 keystones (r440).
 * Angles are degrees, counter-clockwise from +x.
 */
type Entry = [name: string, desc: string, mods: Parameters<typeof mods>[1][], triggers?: Trigger[]];
type Sector = PassiveNodeDef['sector'];

export const RADII = { origin: 110, inner: 140, mid: 240, outer: 350, rim: 440 } as const;
const norm = (a: number): number => ((a % 360) + 360) % 360;
const T = (...t: Tag[]): Tag[] => t;

const NODES = new Map<string, PassiveNodeDef>();
function add(id: string, kind: PassiveNodeDef['kind'], ring: PassiveNodeDef['ring'], angle: number, sector: Sector, cluster: string, [name, description, entries, triggers]: Entry, originClass?: ClassId): string {
  const modifiers: Modifier[] = mods(`passive:${id}`, ...entries);
  NODES.set(id, { id, name, kind, ring, radius: RADII[ring], angle: norm(angle), sector, cluster, description, modifiers, triggers: triggers ?? [], edges: [], ...(originClass ? { originClass } : {}) });
  return id;
}
function link(a: string, b: string): void {
  const na = NODES.get(a);
  const nb = NODES.get(b);
  if (!na || !nb || a === b) throw new Error(`Bad passive edge ${a} <-> ${b}`);
  if (!na.edges.includes(b)) na.edges.push(b);
  if (!nb.edges.includes(a)) nb.edges.push(a);
}

// ---- Origins
const ORIGINS: [string, ClassId, number, Sector, Entry][] = [
  ['origin_titan', 'titan', 210, 'STR', ["Titan's Origin", '+4 Max HP', [['maxHp', 'flat', 4]]]],
  ['origin_mercenary', 'mercenary', 330, 'DEX', ["Mercenary's Origin", '+3% Crit Chance', [['critChance', 'flat', 3]]]],
  ['origin_necromancer', 'necromancer', 90, 'INT', ["Necromancer's Origin", '+4 Max Energy Shield', [['maxEs', 'flat', 4]]]],
];
for (const [id, cls, angle, sector, entry] of ORIGINS) add(id, 'origin', 'origin', angle, sector, 'Origin', entry, cls);

// ---- Inner ring: 12 minors, one closed loop
const STR_M: Entry = ['Strength', '+3 Max HP', [['maxHp', 'flat', 3]]];
const STR_D: Entry = ['Brawn', '6% increased Attack damage', [['damage', 'increased', 6, T('Attack')]]];
const DEX_M: Entry = ['Dexterity', '+3% Crit Chance', [['critChance', 'flat', 3]]];
const DEX_D: Entry = ['Agility', '6% increased Attack damage', [['damage', 'increased', 6, T('Attack')]]];
const INT_M: Entry = ['Intelligence', '+3 Max Energy Shield', [['maxEs', 'flat', 3]]];
const INT_D: Entry = ['Insight', '6% increased Spell damage', [['damage', 'increased', 6, T('Spell')]]];
const HYBRID: Entry = ['Attunement', '4% increased damage', [['damage', 'increased', 4]]];
const INNER: Record<number, [Sector, Entry]> = {
  0: ['DEX', DEX_D], 30: ['DEX/INT', HYBRID], 60: ['INT', INT_D], 90: ['INT', INT_M], 120: ['INT', INT_D], 150: ['INT/STR', HYBRID],
  180: ['STR', STR_D], 210: ['STR', STR_M], 240: ['STR', STR_D], 270: ['STR/DEX', HYBRID], 300: ['DEX', DEX_D], 330: ['DEX', DEX_M],
};
for (let a = 0; a < 360; a += 30) add(`inner_${a}`, 'minor', 'inner', a, INNER[a][0], 'Inner Ring', INNER[a][1]);
for (let a = 0; a < 360; a += 30) link(`inner_${a}`, `inner_${norm(a + 30)}`);
for (const [id, , angle] of ORIGINS) for (const d of [-30, 0, 30]) link(id, `inner_${norm(angle + d)}`);

// ---- Mid ring: 6 clusters of minor, NOTABLE, minor(center), NOTABLE, minor
interface MidCluster { key: string; name: string; angle: number; sector: Sector; minors: [Entry, Entry, Entry]; notables: [Entry, Entry] }
const MID: MidCluster[] = [
  { key: 'slam', name: 'Slam & Armor', angle: 180, sector: 'STR',
    minors: [['Impact', '10% increased Stun Buildup', [['stunBuildup', 'increased', 10]]], ['Heavy Hands', '8% increased Melee damage', [['damage', 'increased', 8, T('Melee')]]], ['Plated', '+2 Armor', [['armor', 'flat', 2]]]],
    notables: [['Concussive Blows', '25% increased Stun Buildup and 15% increased Slam damage', [['stunBuildup', 'increased', 25], ['damage', 'increased', 15, T('Slam')]]], ['Iron Skin', '+4 Armor and 12% increased Guard', [['armor', 'flat', 4], ['guard', 'increased', 12]]]] },
  { key: 'bleed', name: 'Bleed & Life', angle: 240, sector: 'STR',
    minors: [['Open Wounds', '10% increased Bleed damage', [['bleedDamage', 'increased', 10]]], ['Vitality', '+4 Max HP', [['maxHp', 'flat', 4]]], ['Resolve', '6% increased Guard', [['guard', 'increased', 6]]]],
    notables: [['Bloodletting', '35% increased Bleed damage; hits against low-HP targets deal 12% More damage', [['bleedDamage', 'increased', 35], ['damage', 'more', 12, { condition: 'target_low_hp' }]]], ['Thick Veins', '+10 Max HP; heal 3 HP every 2 turns', [['maxHp', 'flat', 10]], [trig('passive:thick_veins', 'turn_start', [heal(3)], { every: 2 })]]] },
  { key: 'shock', name: 'Lightning & Ammo', angle: 300, sector: 'DEX',
    minors: [['Static', '8% increased Lightning damage', [['damage', 'increased', 8, T('Lightning')]]], ['Marksman', '8% increased Projectile damage', [['damage', 'increased', 8, T('Projectile')]]], ['Overcharge', '10% increased Electrocute Buildup', [['electrocuteBuildup', 'increased', 10]]]],
    notables: [['Capacitor Rounds', '30% increased Electrocute Buildup and 12% increased Lightning damage', [['electrocuteBuildup', 'increased', 30], ['damage', 'increased', 12, T('Lightning')]]], ['Deep Magazines', '+1 Max Ammo and 12% increased Projectile damage', [['maxAmmo', 'flat', 1], ['damage', 'increased', 12, T('Projectile')]]]] },
  { key: 'cold', name: 'Cold & Freeze', angle: 0, sector: 'DEX',
    minors: [['Chill', '8% increased Cold damage', [['damage', 'increased', 8, T('Cold')]]], ['Footwork', '6% increased Guard', [['guard', 'increased', 6]]], ['Rime', '10% increased Freeze Buildup', [['freezeBuildup', 'increased', 10]]]],
    notables: [["Winter's Bite", '30% increased Freeze Buildup and 12% increased Cold damage', [['freezeBuildup', 'increased', 30], ['damage', 'increased', 12, T('Cold')]]], ['Brittle Foes', '30% More damage against Frozen targets', [['damage', 'more', 30, { condition: 'target_frozen' }]]]] },
  { key: 'doom', name: 'Energy Shield & Doom', angle: 60, sector: 'INT',
    minors: [['Veil', '+3 Max Energy Shield', [['maxEs', 'flat', 3]]], ['Malice', '8% increased Chaos damage', [['damage', 'increased', 8, T('Chaos')]]], ['Omen', '10% increased Doom', [['doom', 'increased', 10]]]],
    notables: [['Veil Weaver', '+7 Max Energy Shield and 15% increased Energy Shield from cards', [['maxEs', 'flat', 7], ['esGain', 'increased', 15]]], ['Harbinger', '25% increased Doom and 10% increased Chaos damage', [['doom', 'increased', 25], ['damage', 'increased', 10, T('Chaos')]]]] },
  { key: 'minion', name: 'Minion & Fire', angle: 120, sector: 'INT',
    minors: [['Servitude', '12% increased Companion damage', [['companionDamage', 'increased', 12]]], ['Cinder', '8% increased Fire damage', [['damage', 'increased', 8, T('Fire')]]], ['Sinew', '12% increased Companion HP', [['companionHp', 'increased', 12]]]],
    notables: [['Bonded Souls', 'Companion has 25% increased HP and +2 damage', [['companionHp', 'increased', 25], ['companionDamage', 'flat', 2]]], ['Kindled Pyres', '35% increased Ignite damage and 10% increased Fire damage', [['igniteDamage', 'increased', 35], ['damage', 'increased', 10, T('Fire')]]]] },
];
for (const c of MID) {
  const ids = [
    add(`mid_${c.key}_m0`, 'minor', 'mid', c.angle - 24, c.sector, c.name, c.minors[0]),
    add(`mid_${c.key}_n0`, 'notable', 'mid', c.angle - 12, c.sector, c.name, c.notables[0]),
    add(`mid_${c.key}_m1`, 'minor', 'mid', c.angle, c.sector, c.name, c.minors[1]),
    add(`mid_${c.key}_n1`, 'notable', 'mid', c.angle + 12, c.sector, c.name, c.notables[1]),
    add(`mid_${c.key}_m2`, 'minor', 'mid', c.angle + 24, c.sector, c.name, c.minors[2]),
  ];
  for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
  link(ids[2], `inner_${c.angle}`);
}

// ---- Outer ring: 3 hybrid groups of 11 (m N m m N m N m m N m)
interface OuterGroup { key: string; angle: number; sector: Sector; minors: Entry[]; notables: Entry[] }
const OUTER: OuterGroup[] = [
  { key: 'sd', angle: 270, sector: 'STR/DEX',
    minors: [['Ferocity', '7% increased Attack damage', [['damage', 'increased', 7, T('Attack')]]], ['Hardiness', '+4 Max HP', [['maxHp', 'flat', 4]]], ['Precision', '+4% Crit Chance', [['critChance', 'flat', 4]]], ['Momentum', '7% increased Attack damage', [['damage', 'increased', 7, T('Attack')]]], ['Cruelty', '+12% Crit Multiplier', [['critMult', 'flat', 12]]], ['Studded', '+2 Armor', [['armor', 'flat', 2]]], ['Ferocity', '7% increased Attack damage', [['damage', 'increased', 7, T('Attack')]]]],
    notables: [["Duelist's Tempo", 'The first card each turn deals 20% More damage', [['damage', 'more', 20, { condition: 'first_card_turn' }]]], ['Savage Momentum', '+8% Crit Chance and +20% Crit Multiplier', [['critChance', 'flat', 8], ['critMult', 'flat', 20]]], ["Marauder's Resolve", 'Start every combat with 8 Guard. +6 Max HP', [['maxHp', 'flat', 6]], [trig('passive:marauders_resolve', 'turn_start', [guard(8)], { onTurn: 1 })]], ['Quickened Reflexes', 'Start every combat with 1 Evasion Charge', [], [trig('passive:quickened_reflexes', 'combat_start', [evasion(1)])]]] },
  { key: 'di', angle: 30, sector: 'DEX/INT',
    minors: [['Elementalist', '7% increased Elemental damage', [['elementalDamage', 'increased', 7]]], ['Conduit', '8% increased Freeze and Electrocute Buildup', [['freezeBuildup', 'increased', 8], ['electrocuteBuildup', 'increased', 8]]], ['Shrouded', '+3 Max Energy Shield', [['maxEs', 'flat', 3]]], ['Elementalist', '7% increased Elemental damage', [['elementalDamage', 'increased', 7]]], ['Warded', '+5% Elemental Resistance', [['resElemental', 'flat', 5]]], ['Alchemy', '10% increased Flask effect', [['flaskEffect', 'increased', 10]]], ['Shrouded', '+3 Max Energy Shield', [['maxEs', 'flat', 3]]]],
    notables: [['Arcane Ballistics', '18% increased Elemental damage', [['elementalDamage', 'increased', 18]]], ['Stormglass', 'Freezing or Electrocuting draws 1 card (once per turn each)', [], [trig('passive:stormglass_freeze', 'on_freeze', [draw(1)], { oncePerTurn: true }), trig('passive:stormglass_shock', 'on_electrocute', [draw(1)], { oncePerTurn: true })]], ['Prismatic Skin', '+12% Elemental and Chaos Resistance', [['resElemental', 'flat', 12], ['resChaos', 'flat', 12]]], ['Overbrewed', '30% increased Flask effect and +4 Flask Charges per kill', [['flaskEffect', 'increased', 30], ['flaskOnKill', 'flat', 4]]]] },
  { key: 'is', angle: 150, sector: 'INT/STR',
    minors: [['Zealotry', '5% increased damage', [['damage', 'increased', 5]]], ['Bulwark', '6% increased Guard', [['guard', 'increased', 6]]], ['Tenacity', '+4 Max HP', [['maxHp', 'flat', 4]]], ['Lingering Pain', '8% increased Ignite, Bleed and Poison damage', [['igniteDamage', 'increased', 8], ['bleedDamage', 'increased', 8], ['poisonDamage', 'increased', 8]]], ['Shell', '+3 Max Energy Shield', [['maxEs', 'flat', 3]]], ['Bulwark', '6% increased Guard', [['guard', 'increased', 6]]], ['Zealotry', '5% increased damage', [['damage', 'increased', 5]]]],
    notables: [['Battlemage', '12% increased Guard and +6 Max Energy Shield', [['guard', 'increased', 12], ['maxEs', 'flat', 6]]], ['Festering Pact', '25% increased Ignite, Bleed and Poison damage', [['igniteDamage', 'increased', 25], ['bleedDamage', 'increased', 25], ['poisonDamage', 'increased', 25]]], ['Soul Bastion', 'Retain 25% of Guard between turns', [['guardRetain', 'flat', 25]]], ['Conqueror', '10% More damage against full-HP targets and 8% increased damage', [['damage', 'more', 10, { condition: 'target_full_hp' }], ['damage', 'increased', 8]]]] },
];
const OUTER_PATTERN = ['m', 'N', 'm', 'm', 'N', 'm', 'N', 'm', 'm', 'N', 'm'] as const;
const OUTER_STEP = 360 / 33;
const outerRing: string[] = [];
for (const g of [OUTER[1], OUTER[2], OUTER[0]]) { // ascending angle: 30, 150, 270
  let mi = 0;
  let ni = 0;
  OUTER_PATTERN.forEach((p, i) => {
    const angle = g.angle + (i - 5) * OUTER_STEP;
    outerRing.push(p === 'm'
      ? add(`outer_${g.key}_${i}`, 'minor', 'outer', angle, g.sector, `Outer ${g.sector}`, g.minors[mi++])
      : add(`outer_${g.key}_${i}`, 'notable', 'outer', angle, g.sector, `Outer ${g.sector}`, g.notables[ni++]));
  });
}
outerRing.forEach((id, i) => link(id, outerRing[(i + 1) % outerRing.length]));

const angDist = (a: number, b: number): number => Math.min(norm(a - b), norm(b - a));
// Each mid cluster's end minors reach out to the nearest outer minor.
for (const c of MID) {
  for (const end of [0, 2]) {
    const from = `mid_${c.key}_m${end}`;
    const angle = c.angle + (end === 0 ? -24 : 24);
    const nearest = outerRing
      .filter((id) => NODES.get(id)?.kind === 'minor')
      .sort((a, b) => angDist(NODES.get(a)!.angle, angle) - angDist(NODES.get(b)!.angle, angle))[0];
    link(from, nearest);
  }
}

// ---- Keystone rim
const KEYSTONES: [string, number, Sector, Entry][] = [
  ['ks_eldritch_battery', 30, 'DEX/INT', ['Eldritch Battery', 'Energy Shield is converted into +1 Max Energy per 25 Max ES (minimum +1). Guard absorbs damage before HP.', [['eldritchBattery', 'override', 1]]]],
  ['ks_chaos_inoculation', 90, 'INT', ['Chaos Inoculation', 'Max HP is 1. Immune to Chaos and Poison. 100% More Energy Shield, which regenerates every turn.', [['chaosInoculation', 'override', 1], ['maxEs', 'more', 100]]]],
  ['ks_resolute_technique', 150, 'INT/STR', ['Resolute Technique', 'Never deal Critical Hits. Attacks ignore Evasion and deal 20% More damage.', [['resoluteTechnique', 'override', 1], ['damage', 'more', 20, T('Attack')]]]],
  ['ks_blood_magic', 210, 'STR', ['Blood Magic', 'You have no Energy. Cards cost 3 HP per Energy. 35% increased Max HP; heal 2 HP on Attack hit.', [['bloodMagic', 'override', 1], ['maxHp', 'increased', 35], ['lifeOnAttackHit', 'flat', 2]]]],
  ['ks_minion_instability', 270, 'STR/DEX', ['Minion Instability', 'Companions reduced below 25% HP explode for 50% of their Max HP as Fire damage to all enemies.', [['minionInstability', 'override', 1]]]],
  ['ks_acrobatics', 330, 'DEX', ['Acrobatics', '50% Less Guard from cards. Dodge Roll costs 0 Energy and fully evades AoE Slams.', [['acrobatics', 'override', 1], ['guard', 'more', -50]]]],
];
for (const [id, angle, sector, entry] of KEYSTONES) {
  add(id, 'keystone', 'rim', angle, sector, 'Keystone', entry);
  const byDistance = [...outerRing].sort((a, b) => angDist(NODES.get(a)!.angle, angle) - angDist(NODES.get(b)!.angle, angle));
  // Keystones that sit exactly over a minor are gated by the two notables that flank it.
  const exact = angDist(NODES.get(byDistance[0])!.angle, angle) < 0.01;
  for (const outer of exact ? byDistance.slice(1, 3) : byDistance.slice(0, 2)) link(id, outer);
}

export const PASSIVE_NODES: PassiveNodeDef[] = [...NODES.values()];
export const ORIGIN_BY_CLASS: Record<ClassId, string> = { titan: 'origin_titan', mercenary: 'origin_mercenary', necromancer: 'origin_necromancer' };
