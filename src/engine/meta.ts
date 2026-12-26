import { Archive } from '../content';
import { ARCHIVE } from '../content/archive';
import { pointsForTier } from './ascendancy';
import { MAX_TIER, waystoneShardMult } from './waystone';
import type { MetaDelta, MetaProfile, RunState } from './types';

export const META_VERSION = 1;
export function createMeta(): MetaProfile {
  return {
    version: META_VERSION, atlasShards: 0, highestTierCleared: -1, classAscendancyPoints: { titan: 0, necromancer: 0, mercenary: 0 },
    unlockedArchiveIds: [], totalRuns: 0, totalVictories: 0, bestEndlessWave: 0, waystoneDrafts: {},
  };
}

/** Section 3.5 formula, for the run so far. */
export function runShards(run: RunState, victory: boolean): number {
  const { floorsCleared, elitesSlain, bossesSlain } = run.stats;
  return Math.floor((floorsCleared * 3 + elitesSlain * 8 + bossesSlain * 25 + (victory ? 60 : 0)) * waystoneShardMult(run.waystone));
}

export function applyMetaDelta(meta: MetaProfile, d: MetaDelta): MetaProfile {
  const next: MetaProfile = { ...meta, classAscendancyPoints: { ...meta.classAscendancyPoints }, atlasShards: meta.atlasShards + d.shards };
  if (d.runStarted) {
    next.totalRuns += 1;
    next.waystoneDrafts = {};
  }
  if (d.victory) next.totalVictories += 1;
  if (d.tierCleared !== undefined) {
    next.highestTierCleared = Math.min(MAX_TIER, Math.max(next.highestTierCleared, d.tierCleared));
    next.classAscendancyPoints[d.classId] = Math.max(next.classAscendancyPoints[d.classId], pointsForTier(d.tierCleared));
  }
  if (d.endlessWave) next.bestEndlessWave = Math.max(next.bestEndlessWave, d.endlessWave);
  return next;
}

export function whyCannotUnlock(meta: MetaProfile, id: string): string | null {
  const def = Archive.get(id);
  if (meta.unlockedArchiveIds.includes(id)) return 'Unlocked';
  if (def.requires && !meta.unlockedArchiveIds.includes(def.requires)) return `Requires ${Archive.get(def.requires).name}`;
  return meta.atlasShards < def.cost ? `Needs ${def.cost} Atlas Shards` : null;
}
export function unlockArchive(meta: MetaProfile, id: string): MetaProfile {
  if (whyCannotUnlock(meta, id)) return meta;
  return { ...meta, atlasShards: meta.atlasShards - Archive.get(id).cost, unlockedArchiveIds: [...meta.unlockedArchiveIds, id] };
}
export const archiveComplete = (meta: MetaProfile): boolean => ARCHIVE.every((a) => meta.unlockedArchiveIds.includes(a.id));
