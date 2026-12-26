import { describe, expect, it } from 'vitest';
import { PASSIVE_NODES } from '../../content/passiveNodes';
import { stepRun } from '../run';
import { activeNodes, allocate, bfs, createPassiveTree, pathTo, refund, weaponPoints, whyCannotAllocate, whyCannotRefund } from '../passiveTree';
import { deriveStats } from '../stats';
import { META, newRun } from './testkit';

const tree = (points = 20) => ({ ...createPassiveTree('titan'), unspentPoints: points });

describe('passive tree', () => {
  it('every node is reachable from every origin', () => {
    const all = new Set(PASSIVE_NODES.map((n) => n.id));
    for (const o of ['origin_titan', 'origin_mercenary', 'origin_necromancer']) expect(bfs(o, all).size).toBe(84);
  });
  it('requires adjacency and points', () => {
    const t = tree(1);
    expect(whyCannotAllocate(t, 'ks_blood_magic', 'shared')).toMatch(/connect/);
    allocate(t, 'inner_210', 'shared');
    expect(whyCannotAllocate(t, 'inner_240', 'shared')).toMatch(/No Passive Points/);
    expect(whyCannotAllocate(tree(), 'origin_necromancer', 'shared')).toBeTruthy();
  });
  it('refunds only when everything left stays connected', () => {
    const t = tree();
    for (const id of ['inner_180', 'mid_slam_m1', 'mid_slam_n0']) allocate(t, id, 'shared');
    expect(whyCannotRefund(t, 'mid_slam_m1')).toMatch(/depend/);
    expect(whyCannotRefund(t, 'mid_slam_n0')).toBeNull();
    expect(whyCannotRefund(t, 'origin_titan')).toBeTruthy();
    refund(t, 'mid_slam_n0');
    refund(t, 'mid_slam_m1');
    expect(t).toMatchObject({ unspentPoints: 19, allocatedShared: ['origin_titan', 'inner_180'] });
  });
  it('allows a refund when a loop still connects the rest', () => {
    const t = tree();
    for (const id of ['inner_180', 'inner_210', 'inner_240', 'inner_270']) allocate(t, id, 'shared');
    expect(whyCannotRefund(t, 'inner_210')).toBeNull(); // origin touches 180, 210 and 240
    expect(whyCannotRefund(t, 'inner_240')).toMatch(/depend/);
  });
  it('keeps Weapon-Set branches apart, shares their points and caps each at 8', () => {
    const t = tree(8);
    allocate(t, 'inner_180', 'set1');
    expect(whyCannotAllocate(t, 'mid_slam_m1', 'set2')).toMatch(/connect/); // set 2 cannot lean on set 1
    expect(whyCannotAllocate(t, 'mid_slam_m1', 'shared')).toMatch(/connect/);
    allocate(t, 'inner_240', 'set2');
    expect([t.unspentPoints, weaponPoints(t)]).toEqual([7, 1]); // one point holds both
    allocate(t, 'mid_slam_m1', 'set1');
    for (const id of ['mid_slam_n0', 'mid_slam_n1', 'mid_slam_m0', 'mid_slam_m2', 'inner_150', 'inner_120']) allocate(t, id, 'set1');
    expect(t.allocatedSet1).toHaveLength(8);
    t.unspentPoints = 5;
    expect(whyCannotAllocate(t, 'inner_90', 'set1')).toMatch(/limited to 8/);
    expect(activeNodes(t, 2)).toEqual(['origin_titan', 'inner_240']);
  });
  it('blocks refunding a Shared node that a Weapon-Set branch hangs from', () => {
    const t = tree();
    allocate(t, 'inner_180', 'shared');
    allocate(t, 'mid_slam_m1', 'set2');
    expect(whyCannotRefund(t, 'inner_180')).toMatch(/depend/);
  });
  it('applies nodes per active set', () => {
    const run = newRun('titan');
    run.passiveTree.allocatedSet1 = ['mid_slam_n1'];
    const base = deriveStats(newRun('titan'), 1).armor;
    expect([deriveStats(run, 1).armor, deriveStats(run, 2).armor]).toEqual([base + 4, base]);
  });
  it('finds shortest paths to keystones', () => {
    const p = pathTo(tree(), 'ks_blood_magic')!;
    expect(p[p.length - 1]).toBe('ks_blood_magic');
    const t = tree(30);
    for (const id of p) allocate(t, id, 'shared');
    expect(p.length).toBeLessThanOrEqual(8);
  });
  it('refunding at a Campfire is limited, and HP cannot be farmed by respeccing', () => {
    let run = newRun('titan');
    run.phase = 'campfire';
    run.campfire = { committed: 'none', respecsLeft: 3 };
    run.passiveTree.unspentPoints = 1;
    run.hp = 40;
    let refunds = 0;
    for (let i = 0; i < 5; i++) {
      run = stepRun(run, { type: 'ALLOCATE_PASSIVE', nodeId: 'inner_210', mode: 'shared' }, META).state;
      const r = stepRun(run, { type: 'REFUND_PASSIVE', nodeId: 'inner_210' }, META).state;
      if (r !== run) refunds++;
      run = r;
    }
    expect(refunds).toBe(3);
    expect(run.hp).toBeLessThanOrEqual(43);
  });
});
