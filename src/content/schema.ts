import { z } from 'zod';
import type { CardEffect, EffectCondition, Modifier, Trigger } from '../engine/types';
import { ANCIENTS, QUEST_RELICS, RELICS } from './ancients';
import { ARCHIVE } from './archive';
import { ASCENDANCIES } from './ascendancies';
import { ALL_CARDS, MERCENARY_CARDS, NECROMANCER_CARDS, NEUTRAL_CARDS, QUEST_CARDS, QUEST_REWARD_CARDS, SKILL_CARDS, TITAN_CARDS } from './cards';
import { BOSS_ENEMIES, ELITE_ENEMIES, ENEMIES, RARE_MODS, STANDARD_ENEMIES } from './enemies';
import { EVENTS } from './events';
import { AFFIXES, ITEM_BASES, UNIQUES } from './items';
import { PASSIVE_NODES } from './passiveNodes';
import { SPIRITS } from './spiritSkills';
import { SUPPORTS } from './supports';
import { WAYSTONE_MODS } from './waystoneMods';

/* ---------------- vocabulary ---------------- */
export const TAGS = ['Attack', 'Spell', 'Melee', 'Projectile', 'AoE', 'Strike', 'Slam', 'Physical', 'Fire', 'Cold', 'Lightning', 'Chaos', 'Minion', 'Curse', 'Guard', 'Movement', 'Sly', 'Ammo', 'Spirit'] as const;
const DAMAGE_TYPES = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'] as const;
const CLASS_IDS = ['titan', 'necromancer', 'mercenary'] as const;
const STATUS_IDS = ['weak', 'vulnerable', 'might', 'fury', 'fortify', 'focus', 'thorns', 'regen', 'enfeeble', 'staggered', 'energized', 'steadfast'] as const;
/** Every stat the engine reads. A modifier naming anything else would silently do nothing, so it is rejected. */
export const STAT_IDS = [
  'damage', 'elementalDamage', 'critChance', 'critMult', 'stunBuildup', 'freezeBuildup', 'electrocuteBuildup', 'allBuildup',
  'igniteDamage', 'bleedDamage', 'poisonDamage', 'doom', 'guard', 'esGain', 'guardRetain', 'maxHp', 'maxEs', 'maxEnergy', 'maxSpirit', 'maxAmmo', 'armor',
  'resElemental', 'resFire', 'resCold', 'resLightning', 'resChaos', 'drawPerTurn', 'firstTurnDrawLess', 'noDodgeTurn1', 'damageTaken', 'restHeal',
  'companionHp', 'companionDamage', 'flaskEffect', 'flaskOnKill', 'flaskMaxCharges', 'flaskSelfEffect', 'flaskCostLess', 'flaskGuard', 'thorns',
  'onPlayHeal', 'onPlayGuard', 'onPlayEs', 'onPlayDoom', 'onPlayFlask', 'onPlayDrawFirst', 'firstPlayDiscount',
  'minorNodeEffect', 'aftershockPct', 'crushingImpacts', 'armorShred', 'guardVsChaos', 'implodingImpacts', 'soullessForm', 'ruptureSoul', 'eternalLife', 'firstSpellMore',
  'hellhound', 'convertToFire', 'alteredFlesh', 'critSelfFire', 'spiritCostLess', 'cullNormal', 'cullTough', 'zealousInquisition', 'elementalWard', 'elementalWardRegen', 'judgeJury',
  'heraldOfAsh', 'enemyThreshold', 'enemyLessDamage', 'lifeOnAttackHit',
  'chaosInoculation', 'bloodMagic', 'resoluteTechnique', 'eldritchBattery', 'minionInstability', 'acrobatics',
] as const;

/* ---------------- shared pieces ---------------- */
const id = z.string().regex(/^[a-z0-9_]+$/);
const text = z.string().min(1);
const tag = z.enum(TAGS);
const damageType = z.enum(DAMAGE_TYPES);
const dotId = z.enum(['ignite', 'bleed', 'poison']);
const lockId = z.enum(['stun', 'freeze', 'electrocute']);
const statusId = z.enum(STATUS_IDS);
const turns = z.number().int().refine((n) => n === -1 || n > 0, 'turns must be positive or -1');

const modifier: z.ZodType<Modifier> = z.object({
  id: text, source: text, stat: z.enum(STAT_IDS), op: z.enum(['flat', 'increased', 'more', 'override']), value: z.number().finite(),
  requiredTags: z.array(tag).min(1).optional(),
  condition: z.enum(['first_card_turn', 'target_frozen', 'target_stunned', 'target_low_hp', 'target_full_hp', 'weapon_set_1', 'weapon_set_2']).optional(),
}).strict();

const condition: z.ZodType<EffectCondition> = z.enum(['target_frozen', 'target_stunned', 'target_electrocuted', 'target_low_hp', 'target_full_hp', 'target_bleeding', 'target_poisoned', 'target_ignited', 'target_vulnerable', 'target_doomed', 'target_broken', 'first_card', 'has_companion', 'has_guard', 'has_es', 'no_ammo', 'player_low_hp']);
const scale = z.object({ per: z.enum(['player_guard', 'player_es', 'player_armor', 'player_missing_hp', 'cards_played', 'ammo', 'companion_hp', 'evasion', 'target_doom', 'target_bleed', 'target_poison', 'target_ignite', 'exhausted', 'hand_size']), factor: z.number().positive() }).strict();
const base = { to: z.enum(['target', 'all', 'random', 'self']).optional(), when: condition.optional() };
const pos = z.number().positive();
const effect: z.ZodType<CardEffect> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('damage'), amount: pos, type: damageType, hits: z.number().int().min(1).max(8).optional(), scale: scale.optional(), bonus: z.object({ when: condition, more: pos }).strict().optional(), ...base }).strict(),
  z.object({ kind: z.literal('dot'), dot: dotId, amount: pos, turns, ...base }).strict(),
  z.object({ kind: z.literal('consume_dot'), dot: dotId, ...base }).strict(),
  z.object({ kind: z.literal('doom'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('status'), status: statusId, value: pos, turns, ...base }).strict(),
  z.object({ kind: z.literal('buildup'), lock: lockId, amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('armor_break'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('guard'), amount: pos, scale: scale.optional(), ...base }).strict(),
  z.object({ kind: z.literal('es'), amount: pos, scale: scale.optional(), ...base }).strict(),
  z.object({ kind: z.literal('heal'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('draw'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('energy'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('ammo'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('reload'), ...base }).strict(),
  z.object({ kind: z.literal('evasion'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('flask'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('cure'), ...base }).strict(),
  z.object({ kind: z.literal('self_damage'), amount: pos, ...base }).strict(),
  z.object({ kind: z.literal('aftershock'), pct: pos, ...base }).strict(),
  z.object({ kind: z.literal('companion'), action: z.enum(['attack', 'heal', 'summon', 'empower']), amount: z.number().min(0), ...base }).strict(),
  z.object({ kind: z.literal('add_card'), cardId: id, count: z.number().int().positive(), pile: z.enum(['hand', 'draw', 'discard']), ...base }).strict(),
]);

const trigger: z.ZodType<Trigger> = z.object({
  id: text, on: z.enum(['combat_start', 'turn_start', 'turn_end', 'on_kill', 'on_stun', 'on_freeze', 'on_electrocute', 'on_crit', 'on_card', 'on_attack', 'on_spell', 'on_slam', 'on_evade', 'on_reload', 'on_flask', 'on_hp_loss', 'on_armor_break', 'on_shatter', 'on_combat_win']),
  effects: z.array(effect).min(1), every: z.number().int().min(2).optional(), onTurn: z.number().int().positive().optional(), oncePerTurn: z.boolean().optional(), chance: z.number().min(1).max(100).optional(), tags: z.array(tag).optional(),
}).strict();
const mods = z.array(modifier);
const triggers = z.array(trigger);

/* ---------------- registries ---------------- */
export const cardSchema = z.object({
  id, name: text, classId: z.enum([...CLASS_IDS, 'neutral']), tier: z.enum(['Common', 'Uncommon', 'Rare', 'Neutral', 'Quest', 'QuestReward', 'Status', 'Curse']),
  starter: z.number().int().positive().optional(), archetype: text, cost: z.number().int().min(0).max(4), ammoCost: z.number().int().positive().max(4).optional(),
  tags: z.array(tag), targeting: z.enum(['enemy', 'all', 'self', 'random']), effects: z.array(effect), keywords: z.array(z.enum(['Exhaust', 'Retain', 'Innate', 'Unplayable'])).optional(),
  weaponSet: z.union([z.literal(1), z.literal(2)]).optional(), cooldown: z.number().int().positive().optional(), baseCrit: z.number().min(0).max(100).optional(),
  sockets: z.union([z.literal(1), z.literal(2)]), handBurn: z.number().positive().optional(),
  quest: z.object({ objective: z.enum(['shatter', 'stun', 'full_es', 'elite']), required: z.number().int().positive(), rewardKind: z.enum(['card', 'relic']), rewardId: id }).strict().optional(),
  note: text.optional(), flavor: text.optional(),
}).strict().superRefine((c, ctx) => {
  const issue = (message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${c.id}: ${message}` });
  if (new Set(c.tags).size !== c.tags.length) issue('duplicate tags');
  if (c.ammoCost && !c.tags.includes('Ammo')) issue('ammoCost without the Ammo tag');
  if (!c.keywords?.includes('Unplayable') && c.effects.length === 0 && c.tier !== 'Curse') issue('playable card without effects');
  for (const e of c.effects) {
    if (e.kind !== 'damage') continue;
    if (!c.tags.includes(e.type)) issue(`deals ${e.type} damage without the tag`);
    if (!c.tags.includes('Attack') && !c.tags.includes('Spell')) issue('damage card must be an Attack or a Spell');
    if (e.to === 'all' && !c.tags.includes('AoE')) issue('hits all enemies without the AoE tag');
  }
});
export const supportSchema = z.object({
  id, name: text, colors: z.array(z.enum(['red', 'green', 'blue'])).min(1), requiredTags: z.array(tag), excludedTags: z.array(tag), modifiers: mods,
  behavior: z.object({ repeatPct: pos, chainPct: pos, forkPct: pos, aoePct: pos, lifetap: z.boolean(), cullNormal: pos, cullBoss: pos, consumeFreezeMore: pos, evasionOnPlay: pos, exhaustAfterPlays: pos, extraTurns: pos, cooldown: pos, triggerOnFreeze: z.boolean(), physicalOnly: z.boolean(), companionIntercept: z.boolean() }).partial().strict(),
  costDelta: z.number().int().min(-2).max(2), spiritCostDelta: z.number().int().min(0), archiveId: id.optional(), description: text,
}).strict().refine((s) => !s.requiredTags.some((t) => s.excludedTags.includes(t)), 'a tag cannot be both required and excluded')
  .refine((s) => s.modifiers.length > 0 || Object.keys(s.behavior).length > 0, 'support has no effect');
const companion = z.object({ id, name: text, hp: pos, damage: pos, hits: z.number().int().positive(), damageType, tags: z.array(tag), respawnTurns: z.number().int().positive(), sprite: text }).strict();
export const spiritSchema = z.object({ id, name: text, classId: z.enum(CLASS_IDS), spiritCost: z.number().int().min(20).max(60), tags: z.array(tag).refine((t) => t.includes('Spirit'), 'needs the Spirit tag'), modifiers: mods, triggers, companion: companion.optional(), description: text }).strict()
  .refine((s) => s.modifiers.length + s.triggers.length > 0 || !!s.companion, 'spirit has no effect');
export const passiveSchema = z.object({
  id, name: text, kind: z.enum(['origin', 'minor', 'notable', 'keystone']), ring: z.enum(['origin', 'inner', 'mid', 'outer', 'rim']), radius: pos, angle: z.number().min(0).lt(360),
  sector: z.enum(['STR', 'DEX', 'INT', 'STR/DEX', 'DEX/INT', 'INT/STR']), cluster: text, description: text, modifiers: mods, triggers, edges: z.array(id).min(1), originClass: z.enum(CLASS_IDS).optional(),
}).strict().refine((n) => n.modifiers.length + n.triggers.length > 0, 'node has no effect');
export const ascendancySchema = z.object({
  id: z.enum(['earthshaker', 'warbringer', 'lich', 'infernalist', 'tactician', 'witchhunter']), name: text, classId: z.enum(CLASS_IDS), theme: text,
  nodes: z.array(z.object({ id, name: text, cost: z.literal(2), description: text, modifiers: mods, triggers }).strict().refine((n) => n.modifiers.length + n.triggers.length > 0, 'node has no effect')).length(4),
}).strict();
export const waystoneModSchema = z.object({ id: z.string().regex(/^mod_/), name: text, slot: z.enum(['prefix', 'suffix']), stat: text, value: pos, shardBonus: z.number().min(5).max(20), description: text }).strict();
const move = z.object({
  id, name: text, kind: z.enum(['attack', 'multi_attack', 'slam_aoe', 'guard', 'buff', 'debuff', 'afflict_card']), damage: pos.optional(), hits: z.number().int().min(2).optional(), damageType: damageType.optional(),
  guard: z.number().min(0).optional(), guardAll: pos.optional(), heal: pos.optional(), evasion: pos.optional(),
  selfStatus: z.object({ id: statusId, value: pos, turns }).strict().optional(), playerStatus: z.object({ id: statusId, value: pos, turns }).strict().optional(),
  playerDot: z.object({ id: dotId, perTurn: pos, turns: z.number().int().positive() }).strict().optional(),
  affliction: z.object({ id: z.enum(['mana_siphoned', 'volatile', 'shackled', 'withered', 'hexed']), count: z.number().int().positive() }).strict().optional(),
}).strict().refine((m) => !['attack', 'multi_attack', 'slam_aoe'].includes(m.kind) || (m.damage !== undefined && m.damageType !== undefined), 'attack move needs damage')
  .refine((m) => m.kind !== 'multi_attack' || (m.hits ?? 0) > 1, 'multi_attack needs hits');
export const enemySchema = z.object({
  id, name: text, tier: z.enum(['standard', 'elite', 'boss']), act: z.union([z.literal(1), z.literal(2), z.literal(3)]), biome: z.enum(['A', 'B']), size: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  hp: z.tuple([pos, pos]).refine(([a, b]) => a <= b, 'hp range is inverted'), armor: z.number(), energyShield: pos.optional(), resistances: z.record(damageType, z.number().min(-50).max(75)), ailmentThreshold: pos,
  moves: z.array(move).min(2), phases: z.array(z.object({ belowHpPct: z.number().min(1).max(100), name: text, sequence: z.array(id).min(2) }).strict()).min(1),
  sprite: z.object({ rig: z.enum(['humanoid', 'beast', 'blob', 'floating', 'giant', 'serpent', 'construct']), primary: z.string().regex(/^#[0-9a-f]{6}$/i), secondary: z.string().regex(/^#[0-9a-f]{6}$/i), glow: z.string().regex(/^#[0-9a-f]{6}$/i), weapon: z.enum(['none', 'sword', 'hammer', 'axe', 'staff', 'claws', 'bow', 'orb', 'scythe']), scale: pos, horns: z.boolean().optional(), cape: z.boolean().optional() }).strict(),
}).strict().superRefine((e, ctx) => {
  const ids = new Set(e.moves.map((m) => m.id));
  const used = new Set(e.phases.flatMap((p) => p.sequence));
  for (const m of used) if (!ids.has(m)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${e.id}: unknown move ${m}` });
  for (const m of ids) if (!used.has(m)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${e.id}: move ${m} is never used` });
  if (e.phases[0].belowHpPct !== 100) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${e.id}: first phase must start at 100%` });
  if (e.tier === 'boss' && e.phases.length < 2) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${e.id}: bosses are multi-phase` });
});
const slot = z.enum(['weapon', 'armor', 'amulet', 'ring', 'life_flask', 'utility_flask']);
export const itemSchema = z.object({
  id, name: text, slot, unique: z.boolean(), classId: z.enum(CLASS_IDS).optional(), modifiers: mods, triggers, archiveId: id.optional(), description: text,
  flask: z.object({ charges: pos, perUse: pos, effects: z.array(effect).min(1) }).strict().optional(),
}).strict().refine((i) => i.slot.endsWith('_flask') === !!i.flask, 'flask slots need flask data, other slots must not have it');
export const affixSchema = z.object({
  id, name: text, slot: z.enum(['prefix', 'suffix']), target: z.enum(['card', 'gear', 'flask']), anyTags: z.array(tag).min(1).optional(), needsDamage: z.boolean().optional(), stat: z.enum(STAT_IDS), op: z.enum(['flat', 'increased', 'more']),
  range: z.tuple([pos, pos]).refine(([a, b]) => a <= b), text: z.string().includes('#'),
}).strict();
const orb = z.enum(['transmute', 'augment', 'regal', 'chaos', 'jeweller', 'vaal']);
const n = z.number().int();
const pickup = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('gold'), amount: n }).strict(), z.object({ kind: z.literal('hp'), amount: n }).strict(), z.object({ kind: z.literal('hp_pct'), amount: n }).strict(), z.object({ kind: z.literal('max_hp'), amount: n }).strict(),
  z.object({ kind: z.literal('card'), cardId: id }).strict(), z.object({ kind: z.literal('random_card'), tier: z.enum(['Common', 'Uncommon', 'Rare']) }).strict(), z.object({ kind: z.literal('remove_card'), pool: z.enum(['starter', 'curse']) }).strict(),
  z.object({ kind: z.literal('support') }).strict(), z.object({ kind: z.literal('currency'), orb, amount: n.positive() }).strict(), z.object({ kind: z.literal('random_currency'), amount: n.positive() }).strict(), z.object({ kind: z.literal('equipment'), unique: z.boolean() }).strict(),
  z.object({ kind: z.literal('passive_points'), amount: n.positive() }).strict(), z.object({ kind: z.literal('flask_charges'), amount: n }).strict(), z.object({ kind: z.literal('socket_random'), amount: n.positive() }).strict(), z.object({ kind: z.literal('transform_starters'), amount: n.positive() }).strict(),
  z.object({ kind: z.literal('relic'), relicId: id }).strict(), z.object({ kind: z.literal('quest'), cardId: id }).strict(), z.object({ kind: z.literal('elite_fight') }).strict(),
]);
export const relicSchema = z.object({ id, name: text, upside: text, downside: text, modifiers: mods, triggers, onPickup: z.array(pickup).min(1).optional() }).strict()
  .refine((r) => r.modifiers.length + r.triggers.length + (r.onPickup?.length ?? 0) > 0, 'relic has no effect');
export const ancientSchema = z.object({ id, name: text, act: z.union([z.literal(1), z.literal(2), z.literal(3)]), epithet: text, intro: text, blessings: z.array(relicSchema).length(3) }).strict();
export const eventSchema = z.object({
  id, name: text, act: z.union([z.literal(1), z.literal(2), z.literal(3)]), body: text,
  options: z.array(z.object({ label: text, upside: text, cost: text, effects: z.array(pickup).min(1), gamble: z.object({ pct: z.number().min(1).max(99), elseEffects: z.array(pickup).min(1) }).strict().optional(), outcome: text, requires: z.object({ gold: pos.optional(), hp: pos.optional() }).strict().optional() }).strict()).min(2),
}).strict();
export const archiveSchema = z.object({ id, name: text, cost: z.number().int().positive(), group: z.enum(['biome', 'pool', 'satchel', 'respec']), requires: id.optional(), description: text }).strict();

/* ---------------- whole-registry validation ---------------- */

/** Section 7 budget. */
export const CONTENT_BUDGET: Record<string, [actual: () => number, expected: number]> = {
  'Titan cards': [() => TITAN_CARDS.length, 30], 'Necromancer cards': [() => NECROMANCER_CARDS.length, 30], 'Mercenary cards': [() => MERCENARY_CARDS.length, 30],
  'Spirit cards': [() => SPIRITS.length, 12], 'Support gems': [() => SUPPORTS.length, 20], 'Support gems from run 1': [() => SUPPORTS.filter((s) => !s.archiveId).length, 14],
  'Neutral cards': [() => NEUTRAL_CARDS.length, 8], 'Quest cards': [() => QUEST_CARDS.length, 4],
  'Passive nodes': [() => PASSIVE_NODES.length, 84], 'Passive origins': [() => PASSIVE_NODES.filter((p) => p.kind === 'origin').length, 3], 'Passive minors': [() => PASSIVE_NODES.filter((p) => p.kind === 'minor').length, 51],
  'Passive notables': [() => PASSIVE_NODES.filter((p) => p.kind === 'notable').length, 24], 'Passive keystones': [() => PASSIVE_NODES.filter((p) => p.kind === 'keystone').length, 6],
  Ascendancies: [() => ASCENDANCIES.length, 6], 'Ascendancy nodes': [() => ASCENDANCIES.flatMap((a) => a.nodes).length, 24],
  'Map prefixes': [() => WAYSTONE_MODS.filter((m) => m.slot === 'prefix').length, 9], 'Map suffixes': [() => WAYSTONE_MODS.filter((m) => m.slot === 'suffix').length, 9],
  'Equipment bases': [() => ITEM_BASES.length, 16], Uniques: [() => UNIQUES.length, 15],
  'Standard enemies': [() => STANDARD_ENEMIES.length, 18], Elites: [() => ELITE_ENEMIES.length, 9], 'Rare mods': [() => RARE_MODS.length, 8], Bosses: [() => BOSS_ENEMIES.length, 6],
  Ancients: [() => ANCIENTS.length, 6], Blessings: [() => ANCIENTS.flatMap((a) => a.blessings).length, 18], Events: [() => EVENTS.length, 15],
};

/** Returns every problem found; an empty list means the content is sound. */
export function validateContent(): string[] {
  const errors: string[] = [];
  const check = (label: string, schema: z.ZodTypeAny, items: readonly { id: string }[]): void => {
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.id)) errors.push(`${label}: duplicate id ${item.id}`);
      seen.add(item.id);
      const r = schema.safeParse(item);
      if (!r.success) for (const i of r.error.issues) errors.push(`${label}/${item.id} ${i.path.join('.')}: ${i.message}`);
    }
  };
  check('card', cardSchema, ALL_CARDS);
  check('support', supportSchema, SUPPORTS);
  check('spirit', spiritSchema, SPIRITS);
  check('passive', passiveSchema, PASSIVE_NODES);
  check('ascendancy', ascendancySchema, ASCENDANCIES);
  check('waystone mod', waystoneModSchema, WAYSTONE_MODS);
  check('enemy', enemySchema, ENEMIES);
  check('item', itemSchema, [...ITEM_BASES, ...UNIQUES]);
  check('affix', affixSchema, AFFIXES);
  check('ancient', ancientSchema, ANCIENTS);
  check('relic', relicSchema, RELICS);
  check('event', eventSchema, EVENTS);
  check('archive', archiveSchema, ARCHIVE);

  for (const [label, [actual, expected]] of Object.entries(CONTENT_BUDGET)) if (actual() !== expected) errors.push(`${label}: expected ${expected}, found ${actual()}`);

  // Cross references
  const cards = new Set(ALL_CARDS.map((c) => c.id));
  const relics = new Set(RELICS.map((r) => r.id));
  const archives = new Set(ARCHIVE.map((a) => a.id));
  for (const q of QUEST_CARDS) {
    if (!q.quest) errors.push(`${q.id}: quest card without quest data`);
    else if (!(q.quest.rewardKind === 'card' ? QUEST_REWARD_CARDS.some((c) => c.id === q.quest!.rewardId) : QUEST_RELICS.some((r) => r.id === q.quest!.rewardId))) errors.push(`${q.id}: unknown reward ${q.quest.rewardId}`);
    if (!EVENTS.some((e) => e.options.some((o) => o.effects.some((f) => f.kind === 'quest' && f.cardId === q.id)))) errors.push(`${q.id}: no event grants this quest`);
  }
  const pickups = [...RELICS.flatMap((r) => r.onPickup ?? []), ...EVENTS.flatMap((e) => e.options.flatMap((o) => [...o.effects, ...(o.gamble?.elseEffects ?? [])]))];
  for (const p of pickups) {
    if ((p.kind === 'card' || p.kind === 'quest') && !cards.has(p.cardId)) errors.push(`pickup references unknown card ${p.cardId}`);
    if (p.kind === 'relic' && !relics.has(p.relicId)) errors.push(`pickup references unknown relic ${p.relicId}`);
  }
  for (const t of [...RELICS, ...UNIQUES, ...SPIRITS, ...PASSIVE_NODES].flatMap((x) => x.triggers)) for (const e of t.effects) if (e.kind === 'add_card' && !cards.has(e.cardId)) errors.push(`${t.id}: unknown card ${e.cardId}`);
  for (const x of [...SUPPORTS, ...UNIQUES]) if (x.archiveId && !archives.has(x.archiveId)) errors.push(`${x.id}: unknown archive ${x.archiveId}`);
  for (const a of ARCHIVE) if (a.requires && !archives.has(a.requires)) errors.push(`${a.id}: unknown requirement ${a.requires}`);

  // Every support must be usable by some card or spirit; every class needs two archetypes.
  for (const s of SUPPORTS) {
    const fits = [...SKILL_CARDS, ...SPIRITS].some((c) => (s.requiredTags.length === 0 || s.requiredTags.some((t) => c.tags.includes(t))) && !s.excludedTags.some((t) => c.tags.includes(t)));
    if (!fits) errors.push(`${s.id}: no card can hold this support`);
  }
  for (const cls of CLASS_IDS) {
    const own = SKILL_CARDS.filter((c) => c.classId === cls);
    for (const [tier, want] of [['Common', 12], ['Uncommon', 12], ['Rare', 6]] as const) if (own.filter((c) => c.tier === tier).length !== want) errors.push(`${cls}: expected ${want} ${tier}`);
    if (new Set(own.map((c) => c.archetype).filter((a) => a !== 'core')).size < 2) errors.push(`${cls}: needs at least 2 archetypes`);
    if (SPIRITS.filter((s) => s.classId === cls).length !== 4) errors.push(`${cls}: needs 4 Spirit Skills`);
    if (ASCENDANCIES.filter((a) => a.classId === cls).length !== 2) errors.push(`${cls}: needs 2 Ascendancies`);
  }
  for (const act of [1, 2, 3] as const) {
    for (const biome of ['A', 'B'] as const) {
      if (STANDARD_ENEMIES.filter((e) => e.act === act && e.biome === biome).length !== 3) errors.push(`Act ${act}${biome}: needs 3 standard enemies`);
      if (BOSS_ENEMIES.filter((e) => e.act === act && e.biome === biome).length !== 1) errors.push(`Act ${act}${biome}: needs 1 boss`);
    }
    if (EVENTS.filter((e) => e.act === act).length !== 5) errors.push(`Act ${act}: needs 5 events`);
    if (ANCIENTS.filter((e) => e.act === act).length !== 2) errors.push(`Act ${act}: needs 2 Ancients`);
  }
  errors.push(...validatePassiveGraph());
  return errors;
}

/** Edges must be symmetric and resolvable, and every node reachable from all three Origins. */
export function validatePassiveGraph(): string[] {
  const errors: string[] = [];
  const nodes = new Map(PASSIVE_NODES.map((p) => [p.id, p]));
  for (const p of PASSIVE_NODES) {
    for (const e of p.edges) {
      if (!nodes.has(e)) errors.push(`passive ${p.id}: unknown edge ${e}`);
      else if (!nodes.get(e)!.edges.includes(p.id)) errors.push(`passive ${p.id} -> ${e} is one-way`);
    }
    if (p.kind === 'keystone' && p.edges.length !== 2) errors.push(`keystone ${p.id}: expected 2 outer edges`);
  }
  for (const origin of PASSIVE_NODES.filter((p) => p.kind === 'origin')) {
    const seen = new Set([origin.id]);
    const queue = [origin.id];
    while (queue.length > 0) for (const e of nodes.get(queue.shift()!)?.edges ?? []) if (nodes.has(e) && !seen.has(e)) { seen.add(e); queue.push(e); }
    if (seen.size !== PASSIVE_NODES.length) errors.push(`${origin.id}: reaches only ${seen.size}/${PASSIVE_NODES.length} nodes`);
  }
  return errors;
}
