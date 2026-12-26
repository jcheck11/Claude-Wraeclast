import { describe, expect, it } from 'vitest';
import { BOSS_ROW, CAMPFIRE_ROW, FIRST_ELITE_ROW, generateActMap, NODE_WEIGHTS, TREASURE_ROW } from '../mapGen';
import { mulberry32 } from '../rng';

const maps = Array.from({ length: 400 }, (_, i) => generateActMap(mulberry32(i)));

describe('act map', () => {
  it('has fixed rows, 3-4 entries and full connectivity both ways', () => {
    for (const m of maps) {
      const rows = (r: number) => m.nodes.filter((n) => n.row === r);
      expect([3, 4]).toContain(rows(1).length);
      expect(rows(1).every((n) => n.type === 'combat')).toBe(true);
      expect(rows(TREASURE_ROW).every((n) => n.type === 'treasure')).toBe(true);
      expect(rows(CAMPFIRE_ROW).every((n) => n.type === 'campfire')).toBe(true);
      expect(rows(BOSS_ROW).map((n) => n.type)).toEqual(['boss']);
      const targets = new Set(m.nodes.flatMap((n) => n.next));
      for (const n of m.nodes) {
        expect(n.col >= 0 && n.col < 7).toBe(true);
        if (n.row > 1) expect(targets.has(n.id)).toBe(true);
        if (n.row < BOSS_ROW) expect(n.next.length).toBeGreaterThan(0);
        for (const id of n.next) expect(m.nodes.find((o) => o.id === id)!.row).toBe(n.row + 1);
      }
      expect(m.nodes.some((n) => n.type === 'elite' && n.row < FIRST_ELITE_ROW)).toBe(false);
    }
  });
  it('never crosses edges', () => {
    for (const m of maps) for (const a of m.nodes) for (const b of m.nodes) {
      if (a.row !== b.row || a.col >= b.col || a.row >= CAMPFIRE_ROW) continue;
      const cols = (n: typeof a) => n.next.map((id) => m.nodes.find((o) => o.id === id)!.col);
      expect(Math.max(...cols(a))).toBeLessThanOrEqual(Math.min(...cols(b)));
    }
  });
  it('follows the Section 2.1 node weights', () => {
    const free = maps.flatMap((m) => m.nodes).filter((n) => n.row > 1 && ![TREASURE_ROW, CAMPFIRE_ROW, BOSS_ROW].includes(n.row));
    for (const [type, weight] of NODE_WEIGHTS) expect(Math.abs((free.filter((n) => n.type === type).length / free.length) * 100 - weight), type).toBeLessThan(1.5);
  });
});
