import { describe, expect, it } from 'vitest';
import { cardTags, getCardCost, supportIllegalReason, whyUnplayable } from '../cards';
import { endTurn, playCard } from '../combat';
import { previewCardResolution } from '../damage';
import { stepRun } from '../run';
import { Cards } from '../../content';
import { dummy, fight, foe, give, META, newRun } from './testkit';
import type { VisualEvent } from '../types';

const tagsOf = (id: string) => Cards.get(id).tags;
const hits = (ev: VisualEvent[], id?: string) => ev.filter((e) => e.type === 'DAMAGE_DEALT' && (!id || e.targetId === id)).map((e) => (e as { amount: number }).amount);

describe('socket legality', () => {
  it('needs an empty socket, a shared tag, no excluded tag and no duplicate', () => {
    expect(supportIllegalReason(tagsOf('t_heavy_strike'), [], 1, 'heavy_swing')).toBeNull();
    expect(supportIllegalReason(tagsOf('t_heavy_strike'), ['brutality'], 1, 'heavy_swing')).toMatch(/No empty socket/);
    expect(supportIllegalReason(tagsOf('t_raise_shield'), [], 1, 'heavy_swing')).toMatch(/Needs Melee/);
    expect(supportIllegalReason(tagsOf('t_ground_slam'), [], 2, 'magnified_effect')).toMatch(/Cannot support AoE/);
    expect(supportIllegalReason(tagsOf('t_heavy_strike'), ['heavy_swing'], 2, 'heavy_swing')).toMatch(/Already/);
    expect(supportIllegalReason(tagsOf('t_raise_shield'), [], 1, 'lifetap')).toBeNull(); // empty requiredTags = any card
  });
  it('is enforced by the reducer, and moves gems between inventory and card', () => {
    const run = newRun('titan');
    run.phase = 'map';
    run.supportInventory = ['heavy_swing', 'conduction'];
    const strike = run.deck.find((c) => c.defId === 't_heavy_strike')!;
    const bad = stepRun(run, { type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: strike.instanceId, supportId: 'conduction' }, META);
    expect(bad.state).toBe(run);
    const good = stepRun(run, { type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: strike.instanceId, supportId: 'heavy_swing' }, META).state;
    expect(good.supportInventory).toEqual(['conduction']);
    expect(good.deck.find((c) => c.instanceId === strike.instanceId)!.socketedSupportIds).toEqual(['heavy_swing']);
    const back = stepRun(good, { type: 'UNSOCKET_SUPPORT', targetKind: 'card', targetId: strike.instanceId, socketIndex: 0 }, META).state;
    expect([...back.supportInventory].sort()).toEqual(['conduction', 'heavy_swing']);
  });
  it('is locked during combat', () => {
    const run = newRun('titan');
    fight(run, [dummy(run)]);
    const r = stepRun(run, { type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: run.deck[0].instanceId, supportId: 'heavy_swing' }, META);
    expect(r.state).toBe(run);
  });
});

describe('cost modifiers', () => {
  const setup = () => {
    const run = newRun('titan');
    fight(run, [dummy(run)]);
    return run;
  };
  it('adds and subtracts Energy, never below 0', () => {
    const run = setup();
    expect(getCardCost(run, give(run, 't_heavy_strike', ['multistrike']))).toMatchObject({ energy: 2, hp: 0 });
    expect(getCardCost(run, give(run, 't_heavy_strike', ['inspiration']))).toMatchObject({ energy: 0 });
    expect(getCardCost(run, give(run, 't_blood_offering', ['inspiration']))).toMatchObject({ energy: 0 });
  });
  it('Lifetap pays 3 HP per Energy and cannot be paid with your last HP', () => {
    const run = setup();
    const card = give(run, 't_sunder', ['lifetap']);
    expect(getCardCost(run, card)).toMatchObject({ energy: 0, hp: 6 });
    const hp = run.hp;
    playCard(run, [], card.instanceId, foe(run).id);
    expect(run.hp).toBe(hp - 6);
    expect(run.combat!.player.energy).toBe(10);
    run.hp = 6;
    expect(whyUnplayable(run, give(run, 't_sunder', ['lifetap']))).toBe('Not enough HP');
  });
  it('Mana Siphoned adds 1 and clears when played', () => {
    const run = setup();
    const card = give(run, 't_heavy_strike');
    card.afflictions.push('mana_siphoned');
    expect(getCardCost(run, card).energy).toBe(2);
    playCard(run, [], card.instanceId, foe(run).id);
    expect(run.combat!.discardPile.find((c) => c.instanceId === card.instanceId)!.afflictions).toEqual([]);
  });
});

describe('triggered and repeating supports', () => {
  it('Multistrike repeats once at 60%', () => {
    const run = newRun('titan');
    fight(run, [dummy(run)]);
    run.passiveTree.allocatedShared.push('ks_resolute_technique'); // no crits; 6 * 1.2 = 7.2
    const ev: VisualEvent[] = [];
    playCard(run, ev, give(run, 't_heavy_strike', ['multistrike']).instanceId, foe(run).id);
    expect(hits(ev)).toEqual([7, 4]); // 7.2 -> 7, 4.32 -> 4
  });
  it('Chain bounces to one other enemy at 75%', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run), dummy(run), dummy(run)]);
    const first = foe(run).id;
    const ev: VisualEvent[] = [];
    const card = give(run, 'm_glacial_bolt', ['chain']);
    const expected = previewCardResolution(run, card, first).enemies[first].damage;
    run.passiveTree.allocatedShared = ['origin_titan'];
    playCard(run, ev, card.instanceId, first);
    const dealt = ev.filter((e) => e.type === 'DAMAGE_DEALT') as Extract<VisualEvent, { type: 'DAMAGE_DEALT' }>[];
    expect(dealt).toHaveLength(2);
    expect(dealt[0].targetId).toBe(first);
    expect(dealt[1].targetId).not.toBe(first);
    if (!dealt[0].crit && !dealt[1].crit) expect(dealt[1].amount).toBe(Math.floor(expected * 0.75));
  });
  it('Fork hits two enemies at 65%, and Magnified Effect hits all at 70%', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run), dummy(run), dummy(run)]);
    const forked = previewCardResolution(run, give(run, 'm_glacial_bolt', ['fork']), foe(run).id);
    expect(Object.values(forked.enemies).map((e) => e.damage)).toEqual([11, 11]); // 18 * 0.65
    const wide = previewCardResolution(run, give(run, 'm_glacial_bolt', ['magnified_effect']), foe(run).id);
    expect(Object.values(wide.enemies).map((e) => e.damage)).toEqual([12, 12, 12]); // 18 * 0.7
  });
  it('Cast on Freeze is unplayable by hand and casts free, once per turn, when an enemy Freezes', () => {
    const run = newRun('necromancer');
    fight(run, [dummy(run, { freezeBuildup: 95, hp: 500, maxHp: 500 }), dummy(run, { freezeBuildup: 95, hp: 500, maxHp: 500 })]);
    const trigger = give(run, 'n_hexblast', ['cast_on_freeze']);
    expect(whyUnplayable(run, trigger)).toMatch(/Frozen/);
    const energy = run.combat!.player.energy;
    const ev: VisualEvent[] = [];
    playCard(run, ev, give(run, 'n_frost_bomb').instanceId); // freezes both
    expect(ev.filter((e) => e.type === 'CARD_PLAYED' && e.cardId === 'n_hexblast')).toHaveLength(1);
    expect(run.combat!.player.energy).toBe(energy - 2);
    expect(run.combat!.discardPile.map((c) => c.defId).sort()).toEqual(['n_frost_bomb', 'n_hexblast']);
  });
  it('Brutality removes non-Physical damage, Biting Frost consumes Freeze', () => {
    const run = newRun('mercenary');
    fight(run, [dummy(run)]);
    foe(run).locks.freeze = true;
    const plain = previewCardResolution(run, give(run, 'm_bolt_shot'), foe(run).id).enemies[foe(run).id].damage;
    expect(previewCardResolution(run, give(run, 'm_bolt_shot', ['biting_frost']), foe(run).id).enemies[foe(run).id].damage).toBe(Math.floor(plain * 1.8));
    playCard(run, [], give(run, 'm_bolt_shot', ['biting_frost']).instanceId, foe(run).id);
    expect(foe(run).locks.freeze).toBe(false);
    expect(previewCardResolution(run, give(run, 'm_glacial_bolt', ['brutality']), foe(run).id).enemies[foe(run).id].damage).toBe(0);
  });
  it('Culling Strike executes at 20% for normal enemies and 10% for Bosses', () => {
    const run = newRun('titan');
    fight(run, [dummy(run, { hp: 25 }), dummy(run, { hp: 25, tier: 'boss' })]);
    const card = give(run, 't_heavy_strike', ['culling_strike']);
    expect(previewCardResolution(run, card, foe(run, 0).id).enemies[foe(run, 0).id].kills).toBe(true); // 25 - 6 = 19%
    expect(previewCardResolution(run, card, foe(run, 1).id).enemies[foe(run, 1).id].kills).toBe(false);
  });
  it('Inspiration exhausts on the 2nd play; Hourglass adds a cooldown; Persistence extends', () => {
    const run = newRun('titan');
    fight(run, [dummy(run, { hp: 900, maxHp: 900 })]);
    const insp = give(run, 't_heavy_strike', ['inspiration']);
    playCard(run, [], insp.instanceId, foe(run).id);
    run.combat!.hand.push(...run.combat!.discardPile.splice(0));
    playCard(run, [], insp.instanceId, foe(run).id);
    expect(run.combat!.exhaustPile).toHaveLength(1);
    const hour = give(run, 't_heavy_strike', ['hourglass']);
    playCard(run, [], hour.instanceId, foe(run).id);
    expect(run.combat!.discardPile[0].cooldown).toBe(2);
    playCard(run, [], give(run, 't_rend', ['persistence']).instanceId, foe(run).id);
    expect(foe(run).dots[0].turns).toBe(4);
  });
  it('Acceleration grants Evasion, Meat Shield makes the companion intercept', () => {
    const run = newRun('necromancer');
    fight(run, [dummy(run)]);
    playCard(run, [], give(run, 'n_bone_ward', ['acceleration']).instanceId);
    expect(run.combat!.player.evasionCharges).toBe(1);
    playCard(run, [], give(run, 'n_army_of_the_dead').instanceId);
    const before = run.combat!.companion!.maxHp;
    playCard(run, [], give(run, 'n_command_dead', ['meat_shield']).instanceId, foe(run).id);
    expect(run.combat!.companion!.interceptsHits).toBe(true);
    expect(run.combat!.companion!.maxHp).toBe(Math.floor(before * 1.4));
    run.combat!.player.evasionCharges = 0;
    const hp = run.hp;
    endTurn(run, []);
    expect(run.hp).toBe(hp);
    expect(run.combat!.companion!.hp).toBeLessThan(run.combat!.companion!.maxHp);
  });
  it('cards keep their corruption tags', () => {
    const run = newRun('titan');
    const card = { ...run.deck[0], corrupted: true, corruption: { outcome: 'mutation' as const, effect: 'mut_sly' as const } };
    expect(cardTags(card)).toContain('Sly');
  });
});
