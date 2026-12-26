import { z } from 'zod';
import { Affixes, Archive, Ascendancies, AscendancyNodes, Cards, Enemies, Events, Items, Passives, Relics, Spirits, Supports, WaystoneMods } from '../content';
import { META_VERSION } from './meta';
import { SCHEMA_VERSION } from './run';
import type { MetaProfile, RunState } from './types';

/** localStorage keys fixed by Section 8.2. */
export const RUN_KEY = 'wraeclast_spire_run_v1';
export const META_KEY = 'wraeclast_spire_meta_v1';

const known = (r: { has: (id: string) => boolean }, label: string): z.ZodEffects<z.ZodString> => z.string().refine((id) => r.has(id), (id) => ({ message: `unknown ${label} "${id}"` }));
const n = z.number().finite();
const int = n.int();
const affix = z.object({ id: known(Affixes, 'affix'), name: z.string(), slot: z.enum(['prefix', 'suffix']), value: n });
const corruption = z.object({ outcome: z.string(), effect: z.string() }).optional();
const rarity = z.enum(['Normal', 'Magic', 'Rare', 'Unique']);
const card = z.object({
  instanceId: z.string(), defId: known(Cards, 'card'), rarity, affixes: z.array(affix), maxSockets: int.min(0).max(4),
  socketedSupportIds: z.array(known(Supports, 'support')), corrupted: z.boolean(), corruption, questProgress: int.optional(),
}).passthrough();
const item = z.object({ instanceId: z.string(), defId: known(Items, 'item'), name: z.string(), slot: z.string(), rarity, affixes: z.array(affix), corrupted: z.boolean(), corruption }).passthrough();
const waystone = z.object({ tier: int.min(0).max(15), modifierIds: z.array(known(WaystoneMods, 'map modifier')), corrupted: z.boolean(), bonusRewardMult: n }).passthrough();
const passiveId = known(Passives, 'passive node');
const enemy = z.object({ id: z.string(), defId: known(Enemies, 'enemy'), hp: n, maxHp: n, intentId: z.string() }).passthrough();
const pile = z.array(card);

/** Checks structure and that every referenced id still exists, so a bad import cannot crash the game later. */
const runSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  phase: z.enum(['ancient_intro', 'map', 'combat', 'reward', 'event', 'campfire', 'merchant', 'treasure', 'victory', 'endless_choice', 'game_over']),
  rng: z.object({ seed: z.string(), map: int, loot: int, combat: int, event: int }),
  classId: z.enum(['titan', 'necromancer', 'mercenary']),
  ascendancyId: known(Ascendancies, 'ascendancy').nullable(), allocatedAscendancyNodes: z.array(known(AscendancyNodes, 'ascendancy node')),
  waystone, act: z.union([z.literal(1), z.literal(2), z.literal(3)]), biomeVariant: z.enum(['A', 'B']), floor: int, endlessWave: int, gold: n, hp: n, maxHp: n, baseMaxHp: n, baseEs: n, maxSpirit: n,
  deck: pile.min(1), supportInventory: z.array(known(Supports, 'support')),
  spiritCards: z.array(z.object({ defId: known(Spirits, 'spirit'), active: z.boolean(), socketedSupportIds: z.array(known(Supports, 'support')) })),
  equipment: z.record(item), currencies: z.object({ transmute: int, augment: int, regal: int, chaos: int, jeweller: int, vaal: int }), relicIds: z.array(known(Relics, 'relic')),
  passiveTree: z.object({ unspentPoints: int, allocatedShared: z.array(passiveId).min(1), allocatedSet1: z.array(passiveId).max(8), allocatedSet2: z.array(passiveId).max(8), freeRespecsRemaining: int }),
  map: z.object({ nodes: z.array(z.object({ id: z.string(), row: int, col: int, type: z.string(), next: z.array(z.string()) })), currentNodeId: z.string().nullable(), visited: z.array(z.string()) }),
  combat: z.object({ kind: z.string(), turn: int, activeWeaponSet: z.union([z.literal(1), z.literal(2)]), player: z.object({ energy: n, guard: n }).passthrough(), enemies: z.array(enemy), drawPile: pile, hand: pile, discardPile: pile, exhaustPile: pile }).passthrough().nullable(),
  pendingReward: z.object({ source: z.string(), cardChoices: pile }).passthrough().nullable(),
  activeEvent: z.object({ eventId: known(Events, 'event'), resolved: z.boolean() }).passthrough().nullable(),
  merchantState: z.object({ items: z.array(z.object({ kind: z.string(), price: n, sold: z.boolean() }).passthrough()) }).passthrough().nullable(),
  campfire: z.object({ committed: z.enum(['none', 'craft', 'done']), respecsLeft: int }).nullable(),
  ancientId: z.string().nullable(), archiveIds: z.array(known(Archive, 'archive')), nextInstanceId: int,
  stats: z.object({ elitesSlain: int, bossesSlain: int, cardsPlayed: int, totalDamageDealt: n, floorsCleared: int }),
}).passthrough();

const metaSchema = z.object({
  version: z.literal(META_VERSION), atlasShards: int.min(0), highestTierCleared: int.min(-1).max(15),
  classAscendancyPoints: z.object({ titan: int.min(0).max(8), necromancer: int.min(0).max(8), mercenary: int.min(0).max(8) }),
  unlockedArchiveIds: z.array(known(Archive, 'archive')), totalRuns: int.min(0), totalVictories: int.min(0), bestEndlessWave: int.min(0),
  waystoneDrafts: z.record(z.object({ config: waystone, rerolls: int })).default({}),
});

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };
function parse<T>(schema: z.ZodTypeAny, raw: unknown): ParseResult<T> {
  const r = schema.safeParse(raw);
  if (r.success) return { ok: true, value: r.data as T };
  const first = r.error.issues[0];
  return { ok: false, error: `${first.path.join('.') || 'save'}: ${first.message}` };
}
const parseJson = (text: string): ParseResult<unknown> => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, error: 'This is not valid JSON.' };
  }
};

export const serializeRun = (run: RunState): string => JSON.stringify(run);
export function deserializeRun(text: string): ParseResult<RunState> {
  const j = parseJson(text);
  return j.ok ? parse<RunState>(runSchema, j.value) : j;
}
export const serializeMeta = (meta: MetaProfile): string => JSON.stringify(meta);
export function deserializeMeta(text: string): ParseResult<MetaProfile> {
  const j = parseJson(text);
  return j.ok ? parse<MetaProfile>(metaSchema, j.value) : j;
}

/** Full export bundle used by the Settings screen. */
export interface SaveBundle { game: 'wraeclast-spire'; meta: MetaProfile; run: RunState | null }
export const exportBundle = (meta: MetaProfile, run: RunState | null): string => JSON.stringify({ game: 'wraeclast-spire', meta, run } satisfies SaveBundle, null, 2);
export function importBundle(text: string): ParseResult<SaveBundle> {
  const j = parseJson(text);
  if (!j.ok) return j;
  const raw = j.value as Partial<SaveBundle> | null;
  if (typeof raw !== 'object' || raw === null || raw.game !== 'wraeclast-spire') return { ok: false, error: 'This file is not a Wraeclast Spire save.' };
  const meta = parse<MetaProfile>(metaSchema, raw.meta);
  if (!meta.ok) return { ok: false, error: `Profile ${meta.error}` };
  if (!raw.run) return { ok: true, value: { game: 'wraeclast-spire', meta: meta.value, run: null } };
  const run = parse<RunState>(runSchema, raw.run);
  return run.ok ? { ok: true, value: { game: 'wraeclast-spire', meta: meta.value, run: run.value } } : { ok: false, error: `Run ${run.error}` };
}
