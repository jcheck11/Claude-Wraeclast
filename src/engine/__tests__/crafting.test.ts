import { describe, expect, it } from 'vitest';
import { ALL_CARDS } from '../../content/cards';
import { applyOrb, corrupt, eligibleAffixes, VAAL_WEIGHTS, whyCannotCraft, type CraftTarget } from '../crafting';
import { createCard, rollEquipment } from '../loot';
import { mulberry32 } from '../rng';
import { stepRun } from '../run';
import { META, newRun } from './testkit';
import type { CurrencyId, RunState } from '../types';

const target = (run: RunState, id = 't_heavy_strike'): CraftTarget & { kind: 'card' } => ({ kind: 'card', card: createCard(run, id) });

describe('currency', () => {
  it('walks Normal -> Magic -> Rare with prefix and suffix rules', () => {
    const rand = mulberry32(1);
    for (let i = 0; i < 200; i++) {
      const t = target(newRun('titan'));
      expect(whyCannotCraft('augment', t)).toMatch(/Magic/);
      applyOrb(rand, 'transmute', t);
      expect(t.card).toMatchObject({ rarity: 'Magic' });
      expect(t.card.affixes).toHaveLength(1);
      applyOrb(rand, 'augment', t);
      expect(new Set(t.card.affixes.map((a) => a.slot)).size).toBe(2);
      expect(whyCannotCraft('augment', t)).toMatch(/Already/);
      applyOrb(rand, 'regal', t);
      expect(t.card.rarity).toBe('Rare');
      expect(new Set(t.card.affixes.map((a) => a.id)).size).toBe(3);
      const before = t.card.affixes.map((a) => a.id);
      applyOrb(rand, 'chaos', t);
      expect(t.card.affixes.filter((a) => !before.includes(a.id))).toHaveLength(1);
    }
  });
  it("Jeweller's Orb stops at 3 sockets; only a Vaal Orb reaches 4", () => {
    const rand = mulberry32(2);
    const t = target(newRun('titan'));
    applyOrb(rand, 'jeweller', t);
    applyOrb(rand, 'jeweller', t);
    expect(t.card.maxSockets).toBe(3);
    expect(whyCannotCraft('jeweller', t)).toMatch(/3 sockets/);
    corrupt(rand, t, 'socket');
    expect(t.card.maxSockets).toBe(4);
  });
  it('only rolls Affixes that fit the card', () => {
    const run = newRun('titan');
    for (const def of ALL_CARDS) {
      const t = target(run, def.id);
      if (whyCannotCraft('transmute', t)) continue;
      const pool = eligibleAffixes(t);
      expect(pool.length, def.id).toBeGreaterThan(3); // even Rare cards must be craftable to the end
      for (const slot of ['prefix', 'suffix'] as const) expect(pool.some((a) => a.slot === slot), `${def.id} ${slot}`).toBe(true);
      if (!def.effects.some((e) => e.kind === 'damage')) expect(pool.every((a) => !a.needsDamage)).toBe(true);
    }
  });
  it('Vaal outcomes follow 35 / 25 / 25 / 15 and lock the target', () => {
    const rand = mulberry32(3);
    const run = newRun('titan');
    const n = 20000;
    const seen: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const t = target(run);
      const o = corrupt(rand, t);
      seen[o] = (seen[o] ?? 0) + 1;
      if (i < 50) for (const orb of ['transmute', 'augment', 'regal', 'chaos', 'jeweller', 'vaal'] as CurrencyId[]) expect(whyCannotCraft(orb, t)).toMatch(/Corrupted/);
    }
    for (const [o, w] of VAAL_WEIGHTS) expect(Math.abs((seen[o] / n) * 100 - w)).toBeLessThan(1.5);
  });
  it('corrupted cards still accept Support Gems', () => {
    const run = newRun('titan');
    run.phase = 'map';
    run.supportInventory = ['heavy_swing'];
    const card = run.deck.find((c) => c.defId === 't_heavy_strike')!;
    corrupt(mulberry32(1), { kind: 'card', card }, 'brick');
    expect(stepRun(run, { type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: card.instanceId, supportId: 'heavy_swing' }, META).state).not.toBe(run);
  });
  it('crafts gear, and refuses sockets on it', () => {
    const run = newRun('titan');
    for (let i = 0; i < 60; i++) {
      const item = rollEquipment(run, 'combat');
      const t: CraftTarget = { kind: 'equipment', item };
      expect(whyCannotCraft('jeweller', t)).toBeTruthy();
      const affixes = item.affixes.length;
      if (item.rarity === 'Normal') { applyOrb(mulberry32(i), 'transmute', t); expect(item.affixes).toHaveLength(affixes + 1); }
      expect(whyCannotCraft('vaal', t)).toBeNull();
    }
  });
});

describe('orbs in a run', () => {
  const atFire = (): RunState => {
    const run = newRun('titan');
    run.phase = 'campfire';
    run.campfire = { committed: 'none', respecsLeft: 3 };
    run.currencies.transmute = 1;
    run.currencies.vaal = 1;
    return run;
  };
  it('are spent at a Campfire, and commit it to crafting', () => {
    const run = atFire();
    const id = run.deck[0].instanceId;
    const a = stepRun(run, { type: 'APPLY_CURRENCY', orb: 'transmute', targetKind: 'card', targetId: id }, META);
    expect(a.events).toEqual([{ type: 'CRAFTED', orb: 'transmute' }]);
    expect(a.state.currencies.transmute).toBe(0);
    expect(stepRun(a.state, { type: 'CAMPFIRE_ACTION', choice: 'rest' }, META).state).toBe(a.state);
    const b = stepRun(a.state, { type: 'APPLY_CURRENCY', orb: 'vaal', targetKind: 'card', targetId: id }, META);
    expect(b.events[0]).toMatchObject({ type: 'CORRUPTION_RESULT' });
    expect(b.state.deck[0].corrupted).toBe(true);
    expect(stepRun(b.state, { type: 'CAMPFIRE_ACTION', choice: 'craft_done' }, META).state.phase).toBe('map');
  });
  it('cannot be used without stock or away from a Campfire', () => {
    const run = atFire();
    const act = { type: 'APPLY_CURRENCY', orb: 'chaos', targetKind: 'card', targetId: run.deck[0].instanceId } as const;
    expect(stepRun(run, act, META).state).toBe(run);
    const away: RunState = { ...run, phase: 'map', campfire: null };
    expect(stepRun(away, { ...act, orb: 'transmute' }, META).state).toBe(away);
  });
});
