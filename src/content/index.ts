import type { AffixDef, ArchiveDef, AscendancyDef, CardDef, EnemyDef, EventDef, ItemDef, PassiveNodeDef, RareModDef, RelicDef, SpiritDef, SupportDef, WaystoneModDef, AncientDef, AscendancyNodeDef } from '../engine/types';
import { ANCIENTS, RELICS } from './ancients';
import { ARCHIVE } from './archive';
import { ASCENDANCIES } from './ascendancies';
import { ALL_CARDS } from './cards';
import { ENEMIES, RARE_MODS } from './enemies';
import { EVENTS } from './events';
import { AFFIXES, ITEM_BASES, UNIQUES } from './items';
import { PASSIVE_NODES } from './passiveNodes';
import { SPIRITS } from './spiritSkills';
import { SUPPORTS } from './supports';
import { WAYSTONE_MODS } from './waystoneMods';

/** Read-only lookup that fails loudly on an unknown id. */
function registry<T extends { id: string }>(label: string, items: readonly T[]): { get: (id: string) => T; has: (id: string) => boolean; all: readonly T[] } {
  const map = new Map(items.map((i) => [i.id, i]));
  if (map.size !== items.length) throw new Error(`Duplicate id in ${label} registry`);
  return {
    all: items,
    has: (id) => map.has(id),
    get: (id) => {
      const item = map.get(id);
      if (!item) throw new Error(`Unknown ${label} id "${id}"`);
      return item;
    },
  };
}

export const Cards = registry<CardDef>('card', ALL_CARDS);
export const Supports = registry<SupportDef>('support', SUPPORTS);
export const Spirits = registry<SpiritDef>('spirit', SPIRITS);
export const Passives = registry<PassiveNodeDef>('passive', PASSIVE_NODES);
export const Ascendancies = registry<AscendancyDef>('ascendancy', ASCENDANCIES);
export const AscendancyNodes = registry<AscendancyNodeDef>('ascendancy node', ASCENDANCIES.flatMap((a) => a.nodes));
export const WaystoneMods = registry<WaystoneModDef>('waystone mod', WAYSTONE_MODS);
export const Enemies = registry<EnemyDef>('enemy', ENEMIES);
export const RareMods = registry<RareModDef>('rare mod', RARE_MODS);
export const Items = registry<ItemDef>('item', [...ITEM_BASES, ...UNIQUES]);
export const Affixes = registry<AffixDef>('affix', AFFIXES);
export const Relics = registry<RelicDef>('relic', RELICS);
export const Ancients = registry<AncientDef>('ancient', ANCIENTS);
export const Events = registry<EventDef>('event', EVENTS);
export const Archive = registry<ArchiveDef>('archive', ARCHIVE);
