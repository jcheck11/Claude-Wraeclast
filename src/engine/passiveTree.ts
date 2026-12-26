import { Passives } from '../content';
import { ORIGIN_BY_CLASS } from '../content/passiveNodes';
import type { ClassId, PassiveTreeState, WeaponSet } from './types';

export const WEAPON_SET_CAP = 8;
export type AllocationMode = 'shared' | 'set1' | 'set2';

export function createPassiveTree(classId: ClassId, freeRespecs = 0): PassiveTreeState {
  return { unspentPoints: 0, allocatedShared: [ORIGIN_BY_CLASS[classId]], allocatedSet1: [], allocatedSet2: [], freeRespecsRemaining: freeRespecs };
}

/** Every node reachable from `start` while staying inside `allowed`. */
export function bfs(start: string, allowed: ReadonlySet<string>): Set<string> {
  const seen = new Set<string>();
  if (!allowed.has(start)) return seen;
  const queue = [start];
  seen.add(start);
  while (queue.length > 0) {
    for (const next of Passives.get(queue.shift()!).edges) {
      if (allowed.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

const listFor = (t: PassiveTreeState, mode: AllocationMode): string[] => (mode === 'shared' ? t.allocatedShared : mode === 'set1' ? t.allocatedSet1 : t.allocatedSet2);
export const allocationOf = (t: PassiveTreeState, id: string): AllocationMode | null =>
  t.allocatedShared.includes(id) ? 'shared' : t.allocatedSet1.includes(id) ? 'set1' : t.allocatedSet2.includes(id) ? 'set2' : null;

/** Nodes active for a Weapon Set (Weapon-Set I/II resolver). */
export const activeNodes = (t: PassiveTreeState, set: WeaponSet): string[] => [...t.allocatedShared, ...(set === 1 ? t.allocatedSet1 : t.allocatedSet2)];

/**
 * One earned point can hold a Weapon-Set I node and a Weapon-Set II node at the same time, so the
 * specialised branches cost max(set1, set2) points between them.
 */
export const weaponPoints = (t: PassiveTreeState): number => Math.max(t.allocatedSet1.length, t.allocatedSet2.length);
export const allocationCost = (t: PassiveTreeState, mode: AllocationMode): 0 | 1 =>
  mode === 'shared' || listFor(t, mode).length + 1 > weaponPoints(t) ? 1 : 0;

export function whyCannotAllocate(t: PassiveTreeState, nodeId: string, mode: AllocationMode): string | null {
  if (allocationOf(t, nodeId)) return 'Already allocated';
  const node = Passives.get(nodeId);
  if (node.kind === 'origin') return 'Another class starts here';
  if (mode !== 'shared' && listFor(t, mode).length >= WEAPON_SET_CAP) return `Weapon Set is limited to ${WEAPON_SET_CAP} points`;
  if (t.unspentPoints < allocationCost(t, mode)) return 'No Passive Points available';
  const trunk = new Set(mode === 'shared' ? t.allocatedShared : activeNodes(t, mode === 'set1' ? 1 : 2));
  if (!node.edges.some((e) => trunk.has(e))) return mode === 'shared' ? 'Must connect to a Shared node' : 'Must connect to a Shared node or this Weapon Set';
  return null;
}

export function allocate(t: PassiveTreeState, nodeId: string, mode: AllocationMode): void {
  const reason = whyCannotAllocate(t, nodeId, mode);
  if (reason) throw new Error(reason);
  t.unspentPoints -= allocationCost(t, mode);
  listFor(t, mode).push(nodeId);
}

/** Legal iff everything left stays connected to the class origin. */
export function whyCannotRefund(t: PassiveTreeState, nodeId: string): string | null {
  const mode = allocationOf(t, nodeId);
  if (!mode) return 'Not allocated';
  const origin = t.allocatedShared[0];
  if (nodeId === origin) return 'Your origin cannot be refunded';
  const shared = t.allocatedShared.filter((n) => n !== nodeId);
  if (mode === 'shared' && bfs(origin, new Set(shared)).size !== shared.length) return 'Other nodes depend on this one';
  for (const [key, list] of [['set1', t.allocatedSet1], ['set2', t.allocatedSet2]] as const) {
    if (mode !== 'shared' && mode !== key) continue;
    const all = [...shared, ...list.filter((n) => n !== nodeId)];
    if (bfs(origin, new Set(all)).size !== all.length) return 'Other nodes depend on this one';
  }
  return null;
}

export function refund(t: PassiveTreeState, nodeId: string): void {
  const reason = whyCannotRefund(t, nodeId);
  if (reason) throw new Error(reason);
  const list = listFor(t, allocationOf(t, nodeId)!);
  const before = weaponPoints(t);
  const wasShared = list === t.allocatedShared;
  list.splice(list.indexOf(nodeId), 1);
  t.unspentPoints += wasShared ? 1 : before - weaponPoints(t);
}

/** Shortest unallocated path (excluding already owned nodes) to a target, for UI hints and the bot. */
export function pathTo(t: PassiveTreeState, targetId: string): string[] | null {
  const owned = new Set(t.allocatedShared);
  if (owned.has(targetId)) return [];
  const prev = new Map<string, string | null>([...owned].map((id) => [id, null]));
  const queue = [...owned];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of Passives.get(id).edges) {
      if (prev.has(next) || Passives.get(next).kind === 'origin' || allocationOf(t, next)) continue;
      prev.set(next, id);
      if (next === targetId) {
        const path: string[] = [];
        for (let cur: string | null = next; cur && !owned.has(cur); cur = prev.get(cur) ?? null) path.unshift(cur);
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}
