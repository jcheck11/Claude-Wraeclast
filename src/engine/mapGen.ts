import { pickWeighted, randInt, sample, shuffle, type RandomFn } from './rng';
import type { ActMapGraph, MapNode, NodeType } from './types';

export const MAP_COLS = 7;
export const MAP_ROWS = 15;
export const TREASURE_ROW = 8;
export const CAMPFIRE_ROW = 14;
export const BOSS_ROW = 15;
/** Section 2.1 weights for every row that is not fixed. */
export const NODE_WEIGHTS: readonly (readonly [NodeType, number])[] = [
  ['combat', 45], ['elite', 14], ['event', 18], ['campfire', 12], ['merchant', 7], ['treasure', 4],
];
/** Elites drawn on earlier rows trade places with a later node, which keeps the overall weights intact. */
export const FIRST_ELITE_ROW = 5;

const nodeId = (row: number, col: number): string => `r${row}c${col}`;

/** 7 x 15 branching DAG: 3-4 entries, no crossing edges, every node on a path from an entry to the Boss. */
export function generateActMap(rand: RandomFn): ActMapGraph {
  const nodes = new Map<string, MapNode>();
  const at = (row: number, col: number): MapNode => {
    const id = nodeId(row, col);
    let n = nodes.get(id);
    if (!n) nodes.set(id, (n = { id, row, col, type: 'combat', next: [] }));
    return n;
  };
  const entryCount = randInt(rand, 3, 4);
  const entries = sample(rand, [0, 1, 2, 3, 4, 5, 6], entryCount);
  const starts = [...entries, ...Array.from({ length: 6 - entryCount }, () => entries[Math.floor(rand() * entries.length)])];

  for (const start of starts) {
    let col = start;
    for (let row = 1; row < CAMPFIRE_ROW; row++) {
      const here = at(row, col);
      const options = [-1, 0, 1].map((d) => col + d).filter((c) => {
        if (c < 0 || c >= MAP_COLS) return false;
        // A diagonal is blocked when the neighbouring column already has the mirrored diagonal.
        const neighbour = c === col ? undefined : nodes.get(nodeId(row, c));
        return !neighbour?.next.includes(nodeId(row + 1, col));
      });
      const nextCol = options[Math.floor(rand() * options.length)];
      const next = at(row + 1, nextCol);
      if (!here.next.includes(next.id)) here.next.push(next.id);
      col = nextCol;
    }
  }
  const boss = at(BOSS_ROW, 3);
  for (const n of nodes.values()) if (n.row === CAMPFIRE_ROW) n.next = [boss.id];

  const list = [...nodes.values()].sort((a, b) => a.row - b.row || a.col - b.col);
  const free: MapNode[] = [];
  for (const n of list) {
    if (n.row === BOSS_ROW) n.type = 'boss';
    else if (n.row === CAMPFIRE_ROW) n.type = 'campfire';
    else if (n.row === TREASURE_ROW) n.type = 'treasure';
    else if (n.row > 1) {
      n.type = pickWeighted(rand, NODE_WEIGHTS);
      free.push(n);
    }
  }
  const early = free.filter((n) => n.row < FIRST_ELITE_ROW && n.type === 'elite');
  const swappable = shuffle(rand, free.filter((n) => n.row >= FIRST_ELITE_ROW && n.type !== 'elite'));
  for (const n of early) {
    const other = swappable.pop();
    n.type = other?.type ?? 'combat';
    if (other) other.type = 'elite';
  }
  return { nodes: list, currentNodeId: null, visited: [] };
}

/** One Endless wave is a short gauntlet: Combat, Elite, Boss. */
export function generateEndlessMap(wave: number): ActMapGraph {
  const types: NodeType[] = ['combat', 'elite', 'boss'];
  return {
    nodes: types.map((type, i) => ({ id: `w${wave}f${i + 1}`, row: i + 1, col: 3, type, next: i < 2 ? [`w${wave}f${i + 2}`] : [] })),
    currentNodeId: null, visited: [],
  };
}

export function reachableNodes(map: ActMapGraph): string[] {
  if (!map.currentNodeId) return map.nodes.filter((n) => n.row === 1).map((n) => n.id);
  return map.nodes.find((n) => n.id === map.currentNodeId)?.next ?? [];
}
