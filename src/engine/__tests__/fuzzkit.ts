import { expect } from 'vitest';
import { ANCIENTS } from '../../content/ancients';
import { stepRun, stepRunInPlace } from '../run';
import { reservedSpirit } from '../stats';
import { mulberry32, pick } from '../rng';
import { rollWaystone } from '../waystone';
import { createRun } from '../run';
import { ASCENDANCIES } from '../../content/ascendancies';
import { legalActions, VETERAN } from './testkit';
import type { ClassId, GameAction, RunState } from '../types';

/** Plain throws: expect() is far too slow for a loop with hundreds of thousands of checks. */
function check(ok: boolean, label: () => string): void {
  if (!ok) throw new Error(label());
}

function invariants(run: RunState, label: () => string): void {
  check(run.hp <= run.maxHp, () => `${label()}: HP above max`);
  check(run.gold >= 0 && run.passiveTree.unspentPoints >= 0, () => `${label()}: negative resources`);
  check(reservedSpirit(run) <= run.maxSpirit, () => `${label()}: Spirit over-reserved`);
  check(run.phase === 'game_over' || run.hp > 0, () => `${label()}: dead but still playing`);
  const c = run.combat;
  if (!c) return;
  check(c.hand.length <= 10, () => `${label()}: hand too large`);
  for (const v of [run.hp, c.player.energy, c.player.guard, c.player.energyShield, c.player.ammo, ...c.enemies.flatMap((e) => [e.hp, e.guard, e.energyShield, e.doom])]) check(Number.isFinite(v) && v >= 0, () => `${label()}: bad value ${v}`);
  check(c.enemies.every((e) => e.hp > 0), () => `${label()}: dead enemy left on the field`);
  const ids = [...c.hand, ...c.drawPile, ...c.discardPile, ...c.exhaustPile].map((k) => k.instanceId);
  check(new Set(ids).size === ids.length, () => `${label()}: duplicated card`);
}

/** Random legal play: no crash, no softlock, no offered action refused, both reducers agree. */
export function fuzzClass(classId: ClassId, seeds: number): void {
  const phases = new Set<string>();
  const meta = { ...VETERAN, unlockedArchiveIds: ['biome_1b', 'biome_2b', 'biome_3b', 'pool_1', 'pool_2', 'pool_3', 'respec_wells'] };
  for (let seed = 0; seed < seeds; seed++) {
    const rand = mulberry32(seed + 1000);
    const asc = pick(rand, ASCENDANCIES.filter((a) => a.classId === classId));
    let run: RunState = createRun({ seed: `fuzz${seed}`, classId, ascendancyId: asc.id, ascendancyNodes: asc.nodes.map((n) => n.id), waystone: rollWaystone(VETERAN, seed % 16).config }, meta);
    // A sturdy hero reaches later acts even when playing at random.
    if (seed % 2 === 0) Object.assign(run, { baseMaxHp: 5000, maxHp: 5000, hp: 5000, gold: 900, currencies: { transmute: 5, augment: 5, regal: 5, chaos: 5, jeweller: 5, vaal: 5 }, passiveTree: { ...run.passiveTree, unspentPoints: 25 } });
    for (let steps = 0; run.phase !== 'game_over' && run.endlessWave < 2 && steps < 1500; steps++) {
      const phase = run.phase;
      const at = (): string => `${classId} seed ${seed} step ${steps} ${phase}`;
      phases.add(phase);
      const actions: GameAction[] = phase === 'ancient_intro' ? ANCIENTS.find((a) => a.id === run.ancientId)!.blessings.map((b) => ({ type: 'PICK_ANCIENT_RELIC', relicId: b.id })) : legalActions(run);
      check(actions.length > 0, () => `${at()}: softlock`);
      // Prefer moves that advance the run so that build tinkering cannot stall it.
      const forward = actions.filter((a) => !['ALLOCATE_PASSIVE', 'REFUND_PASSIVE', 'SOCKET_SUPPORT', 'TOGGLE_SPIRIT_CARD', 'CONCLUDE_RUN'].includes(a.type));
      const action = pick(rand, forward.length > 0 && rand() < 0.75 ? forward : actions);
      const twin = steps % 25 === 0 ? structuredClone(run) : null;
      const r = stepRun(run, action, meta);
      check(r.state !== run, () => `${at()}: ${JSON.stringify(action)} was offered but refused`);
      if (twin) {
        const other = stepRunInPlace(twin, action);
        expect(twin).toEqual(r.state);
        expect(other!.events).toEqual(r.events);
      }
      run = r.state;
      invariants(run, () => `${at()} after ${JSON.stringify(action)}`);
    }
  }
  for (const p of ['map', 'combat', 'reward', 'event', 'campfire', 'merchant', 'treasure']) expect(phases, p).toContain(p);
}
