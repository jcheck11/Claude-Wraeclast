import { WaystoneMods } from '../content';
import { WAYSTONE_MODS } from '../content/waystoneMods';
import { hashString, mulberry32, pick, sample } from './rng';
import type { MetaProfile, WaystoneConfig, WaystoneDraft } from './types';

export const MAX_TIER = 15;

export interface TierScaling {
  hpMult: number;
  damageMult: number;
  mandatoryMods: number;
  extraRareMods: number;
  /** Reference cap from the Section 3.2 table. Tier 0 disables Ascendancy points entirely. */
  ascendancyCap: number;
  shardMult: number;
}
const row = (hpMult: number, damageMult: number, mandatoryMods: number, extraRareMods: number, ascendancyCap: number, shardMult: number): TierScaling => ({ hpMult, damageMult, mandatoryMods, extraRareMods, ascendancyCap, shardMult });

/** Section 3.2. Rows printed as ranges are interpolated linearly across their tiers. */
export const TIERS: readonly TierScaling[] = [
  row(1.0, 1.0, 0, 0, 0, 1.0),
  row(1.1, 1.05, 1, 0, 2, 1.25),
  row(1.18, 1.1, 2, 0, 2, 1.5),
  row(1.26, 1.15, 2, 1, 4, 1.75),
  row(1.35, 1.2, 3, 1, 4, 2.0),
  row(1.45, 1.25, 3, 1, 4, 2.3),
  row(1.55, 1.3, 4, 1, 6, 2.6),
  row(1.65, 1.35, 4, 1, 6, 2.9),
  row(1.75, 1.4, 4, 1, 6, 3.2),
  row(1.9, 1.45, 5, 2, 8, 3.6),
  row(2.02, 1.5, 5, 2, 8, 4.0),
  row(2.15, 1.55, 5, 2, 8, 4.4),
  row(2.3, 1.6, 6, 2, 8, 5.0),
  row(2.46, 1.66, 6, 2, 8, 5.5),
  row(2.63, 1.73, 6, 2, 8, 6.0),
  row(2.8, 1.8, 6, 2, 8, 6.5),
];
export const tierScaling = (tier: number): TierScaling => TIERS[Math.max(0, Math.min(MAX_TIER, tier))];

export const WAYSTONE_COSTS = { alter: 15, exalt: 25, vaal: 40 } as const;
export type WaystoneCraft = keyof typeof WAYSTONE_COSTS;

export const maxSelectableTier = (meta: MetaProfile): number => Math.min(MAX_TIER, meta.highestTierCleared + 1);

/** A fresh Waystone. Seeded from profile progress, not wall-clock, so reloading never rerolls it. */
export function rollWaystone(meta: MetaProfile, tier: number, rerolls = 0): WaystoneDraft {
  const rand = mulberry32(hashString(`waystone|${meta.totalRuns}|${tier}|${rerolls}`));
  const ids = sample(rand, WAYSTONE_MODS, tierScaling(tier).mandatoryMods).map((m) => m.id);
  return { config: { tier, modifierIds: ids, corrupted: false, bonusRewardMult: 1 }, rerolls };
}

export const draftFor = (meta: MetaProfile, tier: number): WaystoneDraft => meta.waystoneDrafts[String(tier)] ?? rollWaystone(meta, tier);

export function whyCannotCraftWaystone(meta: MetaProfile, draft: WaystoneDraft, craft: WaystoneCraft): string | null {
  if (meta.atlasShards < WAYSTONE_COSTS[craft]) return `Needs ${WAYSTONE_COSTS[craft]} Atlas Shards`;
  if (draft.config.corrupted) return 'Waystone is corrupted';
  if (craft === 'alter' && draft.config.modifierIds.length === 0) return 'No Map Modifiers to reroll';
  if (craft === 'exalt' && draft.config.exalted) return 'Already Exalted';
  return null;
}

/** Spends shards and stores the crafted draft on a copy of the profile. */
export function craftWaystone(meta: MetaProfile, tier: number, craft: WaystoneCraft): MetaProfile {
  const draft = draftFor(meta, tier);
  if (whyCannotCraftWaystone(meta, draft, craft)) return meta;
  const rerolls = draft.rerolls + 1;
  const rand = mulberry32(hashString(`waystone|${meta.totalRuns}|${tier}|${craft}|${rerolls}`));
  const config: WaystoneConfig = { ...draft.config, modifierIds: [...draft.config.modifierIds] };
  const unused = (): string[] => WAYSTONE_MODS.map((m) => m.id).filter((id) => !config.modifierIds.includes(id));
  if (craft === 'alter') {
    config.modifierIds = sample(rand, WAYSTONE_MODS, config.modifierIds.length).map((m) => m.id);
  } else if (craft === 'exalt') {
    config.modifierIds.push(pick(rand, unused()));
    config.exalted = true;
    config.bonusRewardMult = 1.3;
  } else {
    config.modifierIds.push(...sample(rand, unused(), 2));
    config.corrupted = true;
    config.startingBonus = rand() < 0.5 ? 'corrupted_3socket_card' : 'unique_gear';
  }
  return { ...meta, atlasShards: meta.atlasShards - WAYSTONE_COSTS[craft], waystoneDrafts: { ...meta.waystoneDrafts, [String(tier)]: { config, rerolls } } };
}

/** Exalted Waystones: +25% Gold and +25% Currency drop rate. */
export const lootMult = (w: WaystoneConfig): number => (w.exalted ? 1.25 : 1);

/** Tier multiplier x map-modifier bonuses x Exalt bonus. */
export function waystoneShardMult(w: WaystoneConfig): number {
  const bonus = w.modifierIds.reduce((s, id) => s + WaystoneMods.get(id).shardBonus, 0);
  return tierScaling(w.tier).shardMult * (1 + bonus / 100) * w.bonusRewardMult;
}
