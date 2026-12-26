import { Ascendancies, AscendancyNodes } from '../content';
import { ASCENDANCIES } from '../content/ascendancies';
import type { AscendancyDef, AscendancyId, ClassId, MetaProfile } from './types';

/** Clearing Tier 0 / 2 / 5 / 9 raises a class to 2 / 4 / 6 / 8 points. */
export const ASCENDANCY_RANKS: readonly { tier: number; points: number }[] = [
  { tier: 0, points: 2 }, { tier: 2, points: 4 }, { tier: 5, points: 6 }, { tier: 9, points: 8 },
];
export const pointsForTier = (tier: number): number => ASCENDANCY_RANKS.reduce((p, r) => (tier >= r.tier ? r.points : p), 0);
export const nextRank = (points: number): { tier: number; points: number } | null => ASCENDANCY_RANKS.find((r) => r.points > points) ?? null;

export const ascendanciesFor = (classId: ClassId): AscendancyDef[] => ASCENDANCIES.filter((a) => a.classId === classId);
/** Any class clearing Tier 0 opens Ascendancy selection account-wide. */
export const ascendancyUnlocked = (meta: MetaProfile): boolean => meta.highestTierCleared >= 0;

/** Tier 0 is the base run with no Ascendancy. From Tier 1 up, every point the class has earned is usable. */
export const usablePoints = (meta: MetaProfile, classId: ClassId, tier: number): number =>
  tier === 0 || !ascendancyUnlocked(meta) ? 0 : meta.classAscendancyPoints[classId];

/** Drops anything the class, choice or point budget does not allow. */
export function legalAscendancy(meta: MetaProfile, classId: ClassId, tier: number, id: AscendancyId | null, nodeIds: readonly string[]): { id: AscendancyId | null; nodes: string[] } {
  if (!id || usablePoints(meta, classId, tier) === 0) return { id: null, nodes: [] };
  const def = Ascendancies.get(id);
  if (def.classId !== classId) return { id: null, nodes: [] };
  let left = usablePoints(meta, classId, tier);
  const nodes: string[] = [];
  for (const n of nodeIds) {
    if (nodes.includes(n) || !def.nodes.some((d) => d.id === n) || AscendancyNodes.get(n).cost > left) continue;
    left -= AscendancyNodes.get(n).cost;
    nodes.push(n);
  }
  return { id, nodes };
}
