import { afterEach, describe, expect, it } from 'vitest';
import { Relics } from '../../content';
import { dodgeRoll, endTurn, playCard, QUEUE_CAP, swapWeaponSet, whyCannotDodge } from '../combat';
import { deriveStats } from '../stats';
import { stepRun } from '../run';
import { dummy, fight, foe, give, META, newRun, startFight } from './testkit';
import type { RunState, VisualEvent } from '../types';

const locked = (ev: VisualEvent[]) => ev.filter((e) => e.type === 'AILMENT_APPLIED' && e.triggered).map((e) => (e as { ailment: string }).ailment);

describe('buildup and lockout', () => {
  it('triggers Heavy Stun at 100, skips one action and then grants immunity', () => {
    const run = newRun('titan');
    fight(run, [dummy(run, { hp: 900, maxHp: 900, stunBuildup: 99, ailmentThreshold: 100 })]);
    const ev: VisualEvent[] = [];
    playCard(run, ev, give(run, 't_heavy_strike').instanceId, foe(run).id);
    expect(locked(ev)).toEqual(['stun']);
    expect(foe(run).locks.stun).toBe(true);
    expect(foe(run).stunBuildup).toBe(0);
    const hp = run.hp;
    endTurn(run, []);
    expect(run.hp).toBe(hp); // the action was skipped
    expect(foe(run).locks.stun).toBe(false);
    expect(foe(run).immunity.stun).toBeGreaterThan(0);
    run.combat!.player.energy = 9;
    playCard(run, [], give(run, 't_heavy_strike').instanceId, foe(run).id);
    expect(foe(run).stunBuildup).toBe(0); // immune: no permanent lockdown
    endTurn(run, []);
    expect(run.hp).toBeLessThan(hp);
  });
  it('builds Freeze from Cold and Electrocute from Lightning', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run, { hp: 900, maxHp: 900, freezeBuildup: 99, electrocuteBuildup: 99, ailmentThreshold: 100 })]);
    const ev: VisualEvent[] = [];
    playCard(run, ev, give(run, 'm_glacial_bolt').instanceId, foe(run).id);
    playCard(run, ev, give(run, 'm_plasma_blast').instanceId, foe(run).id);
    expect(locked(ev).sort()).toEqual(['electrocute', 'freeze']);
  });
});

describe('damage over time and Doom', () => {
  it('ticks at the start of the enemy turn', () => {
    const run = newRun('titan');
    fight(run, [dummy(run, { guard: 50, dots: [{ id: 'bleed', perTurn: 5, turns: 2 }, { id: 'poison', perTurn: 3, turns: 1 }] })]);
    endTurn(run, []);
    expect(foe(run).hp).toBe(92); // ignores Guard
    expect(foe(run).dots).toEqual([{ id: 'bleed', perTurn: 5, turns: 1 }]);
  });
  it('Doom executes as soon as it reaches current HP', () => {
    const run = newRun('necromancer');
    fight(run, [dummy(run, { hp: 20, doom: 20 }), dummy(run)]);
    const id = foe(run).id;
    endTurn(run, []);
    expect(run.combat!.enemies.some((e) => e.id === id)).toBe(false);
  });
});

describe('player turn structure', () => {
  it('starts with 3 Energy and 5 cards, and Guard falls off', () => {
    const run = newRun('titan');
    fight(run, [dummy(run)]);
    startFight(run, [dummy(run)]);
    expect(run.combat!.player.energy).toBe(3);
    expect(run.combat!.hand.length).toBe(5);
    run.combat!.player.guard = 99;
    endTurn(run, []);
    expect(run.combat!.player.guard).toBe(0);
    expect(run.combat!.turn).toBe(2);
  });
  it('Turtle Charm retains up to 40% of Guard', () => {
    const run = newRun('titan', { ascendancy: 'warbringer', nodes: ['wb_turtle_charm'] });
    fight(run, [dummy(run, { statuses: [{ id: 'enfeeble', value: 100, turns: 9 }] })]);
    run.combat!.player.guard = 100;
    endTurn(run, []);
    expect(run.combat!.player.guard).toBe(40);
  });
  it('Dodge Roll costs 1 Energy, evades one hit and has a cooldown', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run)]);
    const hp = run.hp;
    expect(dodgeRoll(run, [])).toBe(true);
    expect(run.combat!.player.energy).toBe(9);
    expect(whyCannotDodge(run)).not.toBeNull();
    const ev: VisualEvent[] = [];
    endTurn(run, ev);
    expect(run.hp).toBe(hp);
    expect(ev.some((e) => e.type === 'EVADED')).toBe(true);
  });
  it('swaps Weapon Set once per turn and applies that set immediately', () => {
    const run = newRun('titan');
    run.passiveTree.allocatedSet2 = ['mid_slam_n1']; // +4 Armor
    fight(run, [dummy(run)]);
    const armor = run.combat!.player.armor;
    expect(swapWeaponSet(run, [])).toBe(true);
    expect(run.combat!.player.armor).toBe(armor + 4);
    expect(swapWeaponSet(run, [])).toBe(false);
    expect(run.combat!.player.energy).toBe(10); // free
  });
  it('mutates nothing on an illegal action', () => {
    const run = newRun('titan');
    fight(run, [dummy(run)], ['t_heavy_strike']);
    run.combat!.player.energy = 0;
    const card = run.combat!.hand[0];
    for (const action of [
      { type: 'PLAY_CARD', instanceId: card.instanceId, targetEnemyId: foe(run).id } as const, { type: 'PLAY_CARD', instanceId: 'nope' } as const,
      { type: 'MOVE_TO_NODE', nodeId: 'r1c1' } as const, { type: 'FINISH_REWARD' } as const, { type: 'APPLY_CURRENCY', orb: 'vaal', targetKind: 'card', targetId: run.deck[0].instanceId } as const,
    ]) {
      const r = stepRun(run, action, META);
      expect(r.state).toBe(run);
      expect(r.events).toEqual([]);
    }
  });
});

describe('keystones', () => {
  const withKeystone = (id: string, cls: 'titan' | 'necromancer' | 'mercenary' = 'titan'): RunState => {
    const run = newRun(cls);
    run.passiveTree.allocatedShared.push(id);
    return run;
  };
  it('Chaos Inoculation: 1 HP, Chaos immune, double ES', () => {
    const base = deriveStats(newRun('necromancer'), 1);
    const s = deriveStats(withKeystone('ks_chaos_inoculation', 'necromancer'), 1);
    expect(s.maxHp).toBe(1);
    expect(s.resistances.Chaos).toBe(100);
    expect(s.maxEs).toBe(base.maxEs * 2);
  });
  it('Eldritch Battery turns ES into Energy', () => {
    const s = deriveStats(withKeystone('ks_eldritch_battery', 'necromancer'), 1);
    expect(s.maxEs).toBe(0);
    expect(s.maxEnergy).toBe(4);
  });
  it('Blood Magic removes Energy and charges 3 HP per point', () => {
    const run = withKeystone('ks_blood_magic');
    fight(run, [dummy(run)]);
    startFight(run, [dummy(run)]);
    expect(run.combat!.player.maxEnergy).toBe(0);
    const hp = run.hp;
    playCard(run, [], give(run, 't_raise_shield').instanceId);
    expect(run.hp).toBe(hp - 3);
  });
  it('Resolute Technique never crits; Acrobatics makes Dodge free', () => {
    expect(deriveStats(withKeystone('ks_resolute_technique', 'mercenary'), 1).critChance).toBe(0);
    const run = withKeystone('ks_acrobatics', 'mercenary');
    fight(run, [dummy(run)]);
    dodgeRoll(run, []);
    expect(run.combat!.player.energy).toBe(10);
  });
  it('Minion Instability detonates a wounded companion', () => {
    const run = withKeystone('ks_minion_instability', 'necromancer');
    fight(run, [dummy(run, { damageMult: 1 })]);
    playCard(run, [], give(run, 'n_army_of_the_dead').instanceId);
    const c = run.combat!.companion!;
    c.interceptsHits = true;
    c.hp = 1;
    const ev: VisualEvent[] = [];
    endTurn(run, ev);
    expect(ev.some((e) => e.type === 'DAMAGE_DEALT' && e.targetId === foe(run).id && e.damageType === 'Fire' && e.amount === Math.floor(c.maxHp * 0.5))).toBe(true);
  });
});

describe('FIFO queue cap', () => {
  const relic = Relics.all[0];
  const original = [...relic.triggers];
  afterEach(() => { relic.triggers.splice(0, relic.triggers.length, ...original); });
  it(`stops an endless trigger loop after ${QUEUE_CAP} items and keeps the game playable`, () => {
    const run = newRun('mercenary');
    run.relicIds = [relic.id];
    fight(run, [dummy(run)]);
    // Reloading makes you gain 1 Guard and reload: loops forever without a cap.
    relic.triggers.push({ id: 'test_loop', on: 'on_reload', effects: [{ kind: 'guard', amount: 1 }, { kind: 'reload' }] }, { id: 'test_start', on: 'on_card', effects: [{ kind: 'reload' }] });
    const ev: VisualEvent[] = [];
    expect(playCard(run, ev, give(run, 'm_bolt_shot').instanceId, foe(run).id)).toBe(true);
    expect(ev.filter((e) => e.type === 'LOOP_CAP_REACHED')).toHaveLength(1);
    expect(run.combat!.player.guard).toBeGreaterThan(30);
    expect(run.combat!.player.guard).toBeLessThanOrEqual(QUEUE_CAP);
    expect(run.combat!.outcome).toBe('ongoing');
    relic.triggers.splice(0, relic.triggers.length, ...original);
    expect(endTurn(run, [])).toBe(true);
  });
});
