import { describe, expect, it } from 'vitest';
import { Cards } from '../../content';
import { ALL_CARDS } from '../../content/cards';
import { playCard } from '../combat';
import { ailmentGain, computeRaw, deductLayers, mitigate, previewCardResolution, previewEnemyIntent } from '../damage';
import { stepRun } from '../run';
import { currentMove } from '../combat';
import { dummy, fight, foe, give, META, newRun } from './testkit';
import type { RunState } from '../types';

const NO_RES = { Physical: 0, Fire: 0, Cold: 0, Lightning: 0, Chaos: 0 };

describe('pipeline steps 2-6: flat, increased, more, crit, status', () => {
  it('applies Flat before Increased before More', () => {
    expect(computeRaw({ base: 10, flat: 5 })).toBe(15);
    expect(computeRaw({ base: 10, flat: 5, increased: 40 })).toBeCloseTo(21);
    // additive increased, multiplicative more: 15 * 1.4 * 1.2 * 1.5
    expect(computeRaw({ base: 10, flat: 5, increased: 40, more: [20, 50] })).toBeCloseTo(37.8);
  });
  it('floors total Reduced at a 0.1 multiplier', () => {
    expect(computeRaw({ base: 100, increased: -500 })).toBeCloseTo(10);
  });
  it('then crit, Weak x0.75, Vulnerable x1.5, Heavy Stunned x1.3', () => {
    expect(computeRaw({ base: 10, critMult: 1.5 })).toBe(15);
    expect(computeRaw({ base: 100, attackerWeak: true })).toBe(75);
    expect(computeRaw({ base: 100, targetVulnerable: true })).toBe(150);
    expect(computeRaw({ base: 100, targetStunned: true })).toBe(130);
    expect(computeRaw({ base: 10, flat: 2, increased: 50, more: [100], critMult: 2, attackerWeak: true, targetVulnerable: true, targetStunned: true })).toBeCloseTo(12 * 1.5 * 2 * 2 * 0.75 * 1.5 * 1.3);
  });
});

describe('step 7: mitigation', () => {
  it('uses armor / (armor + 5 * raw), capped at 75%', () => {
    expect(mitigate(10, 'Physical', 50, NO_RES)).toBeCloseTo(5);
    expect(mitigate(10, 'Physical', 0, NO_RES)).toBe(10);
    expect(mitigate(1, 'Physical', 1000, NO_RES)).toBeCloseTo(0.25);
  });
  it('broken armor increases Physical damage by 2% per point, up to 50%', () => {
    expect(mitigate(100, 'Physical', -10, NO_RES)).toBeCloseTo(120);
    expect(mitigate(100, 'Physical', -99, NO_RES)).toBeCloseTo(150);
  });
  it('clamps resistances to -50..75', () => {
    expect(mitigate(100, 'Fire', 999, { ...NO_RES, Fire: 90 })).toBeCloseTo(25);
    expect(mitigate(100, 'Chaos', 0, { ...NO_RES, Chaos: -80 })).toBeCloseTo(150);
  });
});

describe('step 8: layers and step 9: ailments', () => {
  it('deducts Guard, then Energy Shield, then HP', () => {
    expect(deductLayers(20, { guard: 5, energyShield: 7, hp: 30 })).toEqual({ guardLost: 5, esLost: 7, hpLost: 8, overkill: 0 });
    expect(deductLayers(50, { guard: 5, energyShield: 5, hp: 30 })).toEqual({ guardLost: 5, esLost: 5, hpLost: 30, overkill: 10 });
  });
  it('gain = damage / threshold * 100 * increased * more', () => {
    expect(ailmentGain(20, 40, 0, [])).toBe(50);
    expect(ailmentGain(20, 40, 50, [100])).toBeCloseTo(150);
  });
});

describe('full card resolution', () => {
  it('matches a hand-computed hit through every stage', () => {
    const run = newRun('titan');
    fight(run, [dummy(run, { armor: 20, guard: 3, energyShield: 4, statuses: [{ id: 'vulnerable', value: 1, turns: 2 }] })]);
    const card = give(run, 't_heavy_strike', ['heavy_swing']);
    run.combat!.player.statuses = [{ id: 'might', value: 2, turns: -1 }];
    // (6 + 2 might) * 1.3 more * 1.5 vulnerable = 15.6; mitigated by 20 / (20 + 78) -> 12.41 -> 12
    const p = previewCardResolution(run, card, foe(run).id);
    expect(p.enemies[foe(run).id]).toMatchObject({ damage: 12, guardAfter: 0, esAfter: 0, hpAfter: 95 });
  });

  it('previews exactly what combat then does, for every card in the game', () => {
    let compared = 0;
    for (const def of ALL_CARDS) {
      if (def.keywords?.includes('Unplayable')) continue;
      const run = newRun(def.classId === 'neutral' ? 'mercenary' : def.classId);
      run.relicIds = [];
      fight(run, [dummy(run, { armor: 7, guard: 4, energyShield: 3, doom: 9, ailmentThreshold: 25, dots: [{ id: 'bleed', perTurn: 3, turns: 2 }, { id: 'poison', perTurn: 2, turns: 2 }] })]);
      run.passiveTree.allocatedShared.push('ks_resolute_technique'); // no crits, so previews must be exact
      run.combat!.player.guard = 6;
      const card = give(run, def.id);
      const id = foe(run).id;
      const p = previewCardResolution(run, card, id);
      const guardBefore = run.combat!.player.guard;
      expect(playCard(run, [], card.instanceId, id), def.id).toBe(true);
      const after = run.combat!.enemies.find((e) => e.id === id);
      const want = p.enemies[id];
      expect(run.combat!.player.guard - guardBefore, `${def.id} guard`).toBe(p.guard);
      if (!want) continue;
      compared++;
      if (want.kills) expect(after, def.id).toBeUndefined();
      else {
        expect({ hp: after!.hp, guard: after!.guard, es: after!.energyShield, doom: after!.doom }, def.id).toEqual({ hp: want.hpAfter, guard: want.guardAfter, es: want.esAfter, doom: want.doomAfter });
        expect(after!.locks.stun ? 100 : after!.stunBuildup, `${def.id} stun`).toBeCloseTo(want.stunAfter);
        expect(after!.locks.freeze ? 100 : after!.freezeBuildup, `${def.id} freeze`).toBeCloseTo(want.freezeAfter);
      }
    }
    expect(compared).toBeGreaterThan(60);
  });

  it('never mutates state or consumes RNG while previewing', () => {
    const run = newRun('necromancer');
    fight(run, [dummy(run), dummy(run)]);
    const card = give(run, 'n_bone_storm', ['chain']);
    const before = JSON.stringify(run);
    previewCardResolution(run, card, foe(run).id);
    expect(JSON.stringify(run)).toBe(before);
  });

  it('reports crits separately from the base preview', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run)]);
    const p = previewCardResolution(run, give(run, 'm_bolt_shot'), foe(run).id);
    const id = foe(run).id;
    expect(p.critChance).toBeGreaterThan(0);
    expect(p.critEnemies[id].damage).toBe(Math.floor(p.enemies[id].damage * 1.5));
  });

  it('uses the weapon set the card will swap to', () => {
    const run = newRun('titan');
    run.passiveTree.allocatedSet2 = ['inner_180', 'mid_slam_m1']; // 6% Attack + 8% Melee damage
    fight(run, [dummy(run, { hp: 1000, maxHp: 1000 })]);
    run.combat!.player.guard = 50;
    const bash = give(run, 't_shield_bash'); // weaponSet 2: 4 + 30 = 34, x1.14 = 38.76
    expect(run.combat!.activeWeaponSet).toBe(1);
    expect(previewCardResolution(run, bash, foe(run).id).enemies[foe(run).id].damage).toBe(38);
    expect(playCard(run, [], bash.instanceId, foe(run).id)).toBe(true);
    expect(run.combat!.activeWeaponSet).toBe(2);
  });
});

describe('enemy intents', () => {
  const incoming = (run: RunState): number => previewEnemyIntent(run, foe(run), currentMove(foe(run)))!.total;
  it('shows the same number the attack then deals', () => {
    for (const mods of [[], ['mod_extra_fire'], ['mod_extra_cold', 'mod_extra_light'], ['mod_enrage']]) {
      const run = newRun('titan', { tier: 1, mods });
      fight(run, [dummy(run, { hp: 30, statuses: [{ id: 'might', value: 3, turns: -1 }] })]);
      const expected = incoming(run);
      const hp = run.hp;
      const next = stepRun(run, { type: 'END_TURN' }, META).state;
      expect(expected).toBeGreaterThan(0);
      expect(hp - next.hp, mods.join()).toBe(expected);
    }
  });
  it('spends one Evasion Charge per attack, in acting order, and counts Hasted turns twice', () => {
    for (const [charges, hasted] of [[1, false], [2, false], [1, true], [3, true]] as const) {
      const run = newRun('titan');
      fight(run, [dummy(run, { id: 'a', rareMods: hasted ? ['rm_hasted'] : [] }), dummy(run, { id: 'b' })]);
      run.combat!.turn = 3;
      run.combat!.player.evasionCharges = charges;
      const [a, b] = run.combat!.enemies.map((e) => previewEnemyIntent(run, e, currentMove(e))!);
      const hp = run.hp;
      const next = stepRun(run, { type: 'END_TURN' }, META).state;
      expect(a.evaded).toBe('negated');
      expect(b.evaded).toBe(charges > (hasted ? 2 : 1) ? 'negated' : 'none');
      expect(hp - next.hp, `${charges} charges, hasted ${hasted}`).toBe(a.total + b.total);
    }
  });
  it('accounts for Weak, Vulnerable and Evasion', () => {
    const run = newRun('titan');
    fight(run, [dummy(run)]);
    const base = incoming(run);
    foe(run).statuses.push({ id: 'weak', value: 1, turns: 1 });
    expect(incoming(run)).toBeLessThan(base);
    foe(run).statuses = [];
    run.combat!.player.statuses.push({ id: 'vulnerable', value: 1, turns: 1 });
    expect(incoming(run)).toBeGreaterThan(base);
    run.combat!.player.evasionCharges = 1;
    expect(incoming(run)).toBe(0);
  });
});

it('every damaging card has a positive preview', () => {
  for (const def of ALL_CARDS.filter((c) => c.effects.some((e) => e.kind === 'damage'))) {
    const run = newRun(def.classId === 'neutral' ? 'titan' : def.classId);
    fight(run, [dummy(run, { hp: 999, maxHp: 999 })]);
    const p = previewCardResolution(run, give(run, def.id), foe(run).id);
    expect(p.enemies[foe(run).id].damage, Cards.get(def.id).name).toBeGreaterThan(0);
  }
});
