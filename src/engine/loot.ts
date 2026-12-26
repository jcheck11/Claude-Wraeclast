import { Cards, Items } from '../content';
import { MERCENARY_CARDS, NECROMANCER_CARDS, NEUTRAL_CARDS, TITAN_CARDS } from '../content/cards';
import { ITEM_BASES, UNIQUES } from '../content/items';
import { SUPPORTS } from '../content/supports';
import { corrupt, itemDisplayName, rollAffix, syncFlask } from './crafting';
import { chance, pick, pickWeighted, sample, streamFn } from './rng';
import type { CardDef, CardInstance, CardTier, ClassId, CurrencyId, EquipmentItem, ItemDef, Rarity, RunState, SupportDef } from './types';

export type LootSource = 'combat' | 'elite' | 'boss' | 'merchant';

export const CLASS_CARDS: Record<ClassId, readonly CardDef[]> = { titan: TITAN_CARDS, necromancer: NECROMANCER_CARDS, mercenary: MERCENARY_CARDS };
const newId = (run: RunState, prefix: string): string => `${prefix}${run.nextInstanceId++}`;

export function createCard(run: RunState, defId: string, o: { maxSockets?: number; rarity?: Rarity } = {}): CardInstance {
  const def = Cards.get(defId);
  const craftable = !['Quest', 'Status', 'Curse'].includes(def.tier);
  return {
    instanceId: newId(run, 'c'), defId, rarity: o.rarity ?? (def.tier === 'QuestReward' ? 'Unique' : 'Normal'), affixes: [],
    maxSockets: craftable ? (o.maxSockets ?? def.sockets) : 0, socketedSupportIds: [], corrupted: false, ...(def.quest ? { questProgress: 0 } : {}),
  };
}

const TIER_WEIGHTS: Record<LootSource, readonly (readonly [CardTier, number])[]> = {
  combat: [['Common', 54], ['Uncommon', 32], ['Rare', 5], ['Neutral', 9]],
  merchant: [['Common', 45], ['Uncommon', 42], ['Rare', 13]],
  elite: [['Common', 30], ['Uncommon', 48], ['Rare', 16], ['Neutral', 6]],
  boss: [['Uncommon', 35], ['Rare', 65]],
};

function poolFor(run: RunState, tier: CardTier): readonly CardDef[] {
  return tier === 'Neutral' ? NEUTRAL_CARDS : CLASS_CARDS[run.classId].filter((c) => c.tier === tier && !c.starter);
}

export function rollCards(run: RunState, count: number, source: LootSource): CardInstance[] {
  const rand = streamFn(run.rng, 'loot');
  const out: CardInstance[] = [];
  const seen = new Set<string>();
  for (let guard = 0; out.length < count && guard < 60; guard++) {
    const pool = poolFor(run, pickWeighted(rand, TIER_WEIGHTS[source])).filter((c) => !seen.has(c.id));
    if (pool.length === 0) continue;
    const def = pick(rand, pool);
    seen.add(def.id);
    const card = createCard(run, def.id, { maxSockets: Math.min(3, def.sockets + (chance(rand, 15) ? 1 : 0)) });
    if (chance(rand, 8 + run.act * 6 + (source === 'elite' ? 15 : 0))) {
      card.rarity = 'Magic';
      const affix = rollAffix(rand, { kind: 'card', card });
      if (affix) card.affixes.push(affix);
    }
    out.push(card);
  }
  return out;
}

export function randomCardOfTier(run: RunState, tier: 'Common' | 'Uncommon' | 'Rare'): CardInstance {
  return createCard(run, pick(streamFn(run.rng, 'loot'), poolFor(run, tier)).id);
}

export const availableSupports = (run: RunState): SupportDef[] => SUPPORTS.filter((s) => !s.archiveId || run.archiveIds.includes(s.archiveId));
export function rollSupports(run: RunState, count: number): string[] {
  return sample(streamFn(run.rng, 'loot'), availableSupports(run), count).map((s) => s.id);
}

const CURRENCY_WEIGHTS: readonly (readonly [CurrencyId, number])[] = [['transmute', 28], ['augment', 20], ['regal', 15], ['chaos', 11], ['jeweller', 17], ['vaal', 9]];
export const rollCurrency = (run: RunState): CurrencyId => pickWeighted(streamFn(run.rng, 'loot'), CURRENCY_WEIGHTS);

export const availableUniques = (run: RunState): ItemDef[] => UNIQUES.filter((u) => !u.archiveId || run.archiveIds.includes(u.archiveId));

export function createItem(run: RunState, defId: string, rarity: Rarity): EquipmentItem {
  const rand = streamFn(run.rng, 'loot');
  const def = Items.get(defId);
  const item: EquipmentItem = { instanceId: newId(run, 'i'), defId, name: def.name, slot: def.slot, rarity: def.unique ? 'Unique' : rarity, affixes: [], corrupted: false };
  const affixCount = item.rarity === 'Magic' ? (chance(rand, 50) ? 2 : 1) : item.rarity === 'Rare' ? 3 : 0;
  for (let i = 0; i < affixCount; i++) {
    const want = i === 0 ? undefined : item.affixes[0].slot === 'prefix' && i === 1 ? 'suffix' : i === 1 ? 'prefix' : undefined;
    const affix = rollAffix(rand, { kind: 'equipment', item }, want);
    if (affix) item.affixes.push(affix);
  }
  item.name = itemDisplayName(item);
  syncFlask(item);
  return item;
}

export function rollUnique(run: RunState): EquipmentItem {
  const worn = new Set(Object.values(run.equipment).map((e) => e?.defId));
  const pool = availableUniques(run).filter((u) => !worn.has(u.id) && (u.id !== 'u_quillrain' || run.classId === 'mercenary'));
  const def = pick(streamFn(run.rng, 'loot'), pool.length > 0 ? pool : availableUniques(run));
  return createItem(run, def.id, 'Unique');
}

export function rollEquipment(run: RunState, source: LootSource): EquipmentItem {
  const rand = streamFn(run.rng, 'loot');
  const uniquePct = (source === 'boss' ? 20 : source === 'elite' ? 10 : 3) * (run.archiveIds.includes('pool_3') ? 2 : 1);
  if (chance(rand, uniquePct)) return rollUnique(run);
  const bases = ITEM_BASES.filter((b) => !b.classId || b.classId === run.classId);
  const rarity = pickWeighted<Rarity>(rand, [['Normal', Math.max(5, 40 - run.act * 12)], ['Magic', 45], ['Rare', 6 + run.act * 8 + (source === 'elite' || source === 'boss' ? 20 : 0)]]);
  return createItem(run, pick(rand, bases).id, rarity);
}

/** Vaal Waystone bonus: a corrupted 3-socket card that is guaranteed not to be bricked. */
export function createCorruptedCard(run: RunState): CardInstance {
  const rand = streamFn(run.rng, 'loot');
  const card = randomCardOfTier(run, chance(rand, 50) ? 'Rare' : 'Uncommon');
  card.maxSockets = 3;
  corrupt(rand, { kind: 'card', card }, chance(rand, 60) ? 'empowered' : 'mutation');
  return card;
}
