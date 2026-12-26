import { describe, expect, it } from 'vitest';
import { WAYSTONE_MODS } from '../../content/waystoneMods';
import { Enemies } from '../../content';
import { pointsForTier, usablePoints } from '../ascendancy';
import { whyCannotDodge } from '../combat';
import { rollEliteEncounter, spawnEnemy } from '../encounters';
import { applyMetaDelta, createMeta, runShards, unlockArchive, whyCannotUnlock } from '../meta';
import { stepRun, createRun } from '../run';
import { craftWaystone, draftFor, maxSelectableTier, rollWaystone, TIERS, tierScaling, waystoneShardMult } from '../waystone';
import { dummy, fight, foe, give, META, newRun, startFight, VETERAN, waystone } from './testkit';
import type { MetaProfile, RunState } from '../types';

describe('Waystone tiers 0-15', () => {
  it('matches the fixed rows of the spec table and never decreases', () => {
    expect(TIERS).toHaveLength(16);
    expect(tierScaling(0)).toMatchObject({ hpMult: 1, damageMult: 1, mandatoryMods: 0, shardMult: 1 });
    expect(tierScaling(1)).toMatchObject({ hpMult: 1.1, damageMult: 1.05, mandatoryMods: 1, ascendancyCap: 2, shardMult: 1.25 });
    expect(tierScaling(15)).toMatchObject({ hpMult: 2.8, damageMult: 1.8, mandatoryMods: 6, ascendancyCap: 8, shardMult: 6.5 });
    for (let t = 1; t <= 15; t++) for (const k of ['hpMult', 'damageMult', 'mandatoryMods', 'extraRareMods', 'ascendancyCap', 'shardMult'] as const) expect(TIERS[t][k], `T${t} ${k}`).toBeGreaterThanOrEqual(TIERS[t - 1][k]);
  });
  it('scales spawned enemies', () => {
    const def = Enemies.get('e_mire_leech');
    const at = (tier: number) => spawnEnemy(newRun('titan', { tier }), def);
    expect(at(15).maxHp / at(0).maxHp).toBeCloseTo(2.8, 0);
    expect(at(15).damageMult / at(0).damageMult).toBeCloseTo(1.8, 5);
  });
  it('gives elites extra Rare Mods from Tier 3 and Tier 9', () => {
    // The same loot and combat streams roll the same base count of 1-2, so only the tier bonus differs.
    for (let i = 0; i < 20; i++) {
      const count = (tier: number) => rollEliteEncounter(newRun('titan', { tier, seed: `elite${i}` })).find((e) => e.tier === 'elite')!.rareMods.length;
      expect([1, 2]).toContain(count(0));
      expect(count(3)).toBe(count(0) + 1);
      expect(count(9)).toBe(count(0) + 2);
    }
  });
  it('rolls the mandatory number of distinct modifiers, deterministically', () => {
    for (let t = 0; t <= 15; t++) {
      const { config } = rollWaystone(META, t);
      expect(new Set(config.modifierIds).size).toBe(TIERS[t].mandatoryMods);
      expect(rollWaystone(META, t)).toEqual(rollWaystone(META, t));
    }
  });
  it('makes every one of the 18 modifiers change the run it is applied to', () => {
    // A state sample that covers spawns, derived stats, merchant prices, rewards and one round of combat.
    const sampleRun = (mods: string[]): string => {
      const run = newRun('titan', { tier: 1, mods });
      run.gold = 999;
      const elite = spawnEnemy(run, Enemies.all.find((e) => e.tier === 'elite')!);
      fight(run, [dummy(run, { hp: 30, ailmentThreshold: 40 }), elite]);
      run.equipment.life_flask!.charges = 0;
      run.combat!.player.guard = 0;
      give(run, 't_raise_shield');
      give(run, 't_heavy_strike');
      let s: RunState = run;
      const play = (id: string, target?: string) => { s = stepRun(s, { type: 'PLAY_CARD', instanceId: s.combat!.hand.find((c) => c.defId === id)!.instanceId, targetEnemyId: target }, META).state; };
      play('t_raise_shield');
      play('t_heavy_strike', foe(s).id);
      const guard = s.combat!.player.guard;
      const dodged = stepRun(stepRun({ ...s, hp: s.maxHp }, { type: 'DODGE_ROLL' }, META).state, { type: 'END_TURN' }, META).state;
      const dodge = dodged.combat && whyCannotDodge(dodged);
      const killing: RunState = structuredClone(s);
      killing.combat!.enemies = killing.combat!.enemies.filter((e) => e.tier === 'elite');
      killing.combat!.enemies[0].hp = 1; killing.combat!.enemies[0].armor = 0; killing.combat!.enemies[0].guard = 0; killing.combat!.enemies[0].energyShield = 0; killing.combat!.enemies[0].evasion = 0;
      give(killing, 't_heavy_strike');
      const won = stepRun(killing, { type: 'PLAY_CARD', instanceId: killing.combat!.hand.find((c) => c.defId === 't_heavy_strike')!.instanceId, targetEnemyId: killing.combat!.enemies[0].id }, META).state;
      const later = stepRun(s, { type: 'END_TURN' }, META).state;
      const camp: RunState = { ...structuredClone(run), phase: 'campfire', combat: null, hp: 10, campfire: { committed: 'none', respecsLeft: 3 } };
      const rested = stepRun(camp, { type: 'CAMPFIRE_ACTION', choice: 'rest' }, META).state.hp;
      const shop: RunState = { ...structuredClone(run), phase: 'map', combat: null };
      shop.map = { nodes: [{ id: 'm', row: 1, col: 1, type: 'merchant', next: [] }], currentNodeId: null, visited: [] };
      const prices = stepRun(shop, { type: 'MOVE_TO_NODE', nodeId: 'm' }, META).state.merchantState!.items.map((i) => i.price);
      const fresh: RunState = { ...structuredClone(run), combat: null };
      startFight(fresh, [dummy(fresh)]);
      const handAfflictions = [...fresh.combat!.hand, ...fresh.combat!.drawPile].map((c) => c.afflictions.length);
      return JSON.stringify([elite, run.maxSpirit, guard, dodge, won.hp, won.equipment.life_flask!.charges, later.hp, later.combat?.enemies, later.combat?.hand.map((c) => c.afflictions), rested, prices, handAfflictions]);
    };
    const plain = sampleRun([]);
    // The enemy that afflicts cards only shows the difference when an affliction lands.
    const skip = new Set(WAYSTONE_MODS.filter((m) => m.stat === 'extraAffliction').map((m) => m.id));
    for (const m of WAYSTONE_MODS) if (!skip.has(m.id)) expect(sampleRun([m.id]), m.name).not.toBe(plain);
  });
  it('extraAffliction adds a card to every affliction', () => {
    const id = WAYSTONE_MODS.find((m) => m.stat === 'extraAffliction')!.id;
    const def = Enemies.all.find((e) => e.moves.some((m) => m.kind === 'afflict_card'))!;
    const move = def.moves.find((m) => m.kind === 'afflict_card')!;
    const hits = (mods: string[]): number => {
      const run = newRun('titan', { tier: 1, mods });
      fight(run, [{ ...spawnEnemy(run, def), intentId: move.id, rareMods: [] }]);
      return stepRun(run, { type: 'END_TURN' }, META).events.filter((e) => e.type === 'AFFLICTION_APPLIED').length;
    };
    expect(hits([id])).toBe(hits([]) + 1);
  });
});

describe('Waystone crafting', () => {
  const rich: MetaProfile = { ...createMeta(), atlasShards: 200, highestTierCleared: 3 };
  it('caps tier selection at the highest clear + 1', () => {
    expect(maxSelectableTier(META)).toBe(0);
    expect(maxSelectableTier(rich)).toBe(4);
    expect(maxSelectableTier(VETERAN)).toBe(15);
  });
  it('Alteration rerolls, Exaltation adds one and pays more, Vaal adds two and seals', () => {
    const base = draftFor(rich, 4);
    const altered = craftWaystone(rich, 4, 'alter');
    expect(altered.atlasShards).toBe(185);
    expect(draftFor(altered, 4).config.modifierIds).toHaveLength(base.config.modifierIds.length);
    const exalted = craftWaystone(altered, 4, 'exalt');
    expect(draftFor(exalted, 4).config).toMatchObject({ exalted: true, bonusRewardMult: 1.3 });
    expect(craftWaystone(exalted, 4, 'exalt')).toBe(exalted);
    const vaal = craftWaystone(exalted, 4, 'vaal');
    const final = draftFor(vaal, 4).config;
    expect(new Set(final.modifierIds).size).toBe(base.config.modifierIds.length + 3);
    expect(final.corrupted).toBe(true);
    expect(final.startingBonus).toBeTruthy();
    expect(craftWaystone(vaal, 4, 'alter')).toBe(vaal);
    expect(vaal.atlasShards).toBe(200 - 15 - 25 - 40);
    expect(waystoneShardMult(final)).toBeGreaterThan(waystoneShardMult(base.config));
  });
  it('corrupted Waystones pay their starting bonus', () => {
    const start = (startingBonus: 'corrupted_3socket_card' | 'unique_gear') => createRun({ seed: 's', classId: 'titan', ascendancyId: null, ascendancyNodes: [], waystone: { ...waystone(1), corrupted: true, startingBonus } }, META);
    const card = start('corrupted_3socket_card').deck.find((c) => c.corrupted)!;
    expect(card.maxSockets).toBeGreaterThanOrEqual(3);
    expect(Object.values(start('unique_gear').equipment).some((e) => e?.rarity === 'Unique')).toBe(true);
  });
});

describe('progression', () => {
  /** Puts a run one blow away from killing the Act 3 boss. */
  const lastBlow = (tier: number, meta: MetaProfile = VETERAN) => {
    const run = newRun('titan', { tier, meta });
    run.act = 3;
    fight(run, [dummy(run, { tier: 'boss', hp: 1 })]);
    run.combat!.kind = 'boss';
    const card = give(run, 't_heavy_strike');
    return stepRun(run, { type: 'PLAY_CARD', instanceId: card.instanceId, targetEnemyId: foe(run).id }, meta);
  };
  it('killing the Act 3 boss grants victory, shards, the tier and Ascendancy points', () => {
    for (const [tier, points] of [[0, 2], [1, 2], [2, 4], [4, 4], [5, 6], [9, 8], [15, 8]] as const) {
      const r = lastBlow(tier);
      expect(r.state.phase).toBe('victory');
      expect(r.metaDelta).toMatchObject({ victory: true, tierCleared: tier });
      const meta = applyMetaDelta(createMeta(), r.metaDelta!);
      expect(meta.classAscendancyPoints).toEqual({ titan: points, necromancer: 0, mercenary: 0 });
      expect(meta.highestTierCleared).toBe(tier);
      expect(meta.atlasShards).toBe(runShards(r.state, true));
      expect(pointsForTier(tier)).toBe(points);
    }
  });
  it('replaying an easier tier never lowers progress', () => {
    const meta = applyMetaDelta(VETERAN, lastBlow(0).metaDelta!);
    expect(meta.highestTierCleared).toBe(15);
    expect(meta.classAscendancyPoints.titan).toBe(8);
  });
  it('Tier 0 runs have no Ascendancy; higher tiers use the class points', () => {
    expect(usablePoints(VETERAN, 'titan', 0)).toBe(0);
    expect(usablePoints(VETERAN, 'titan', 1)).toBe(8);
    expect(newRun('titan', { tier: 0, ascendancy: 'warbringer', nodes: ['wb_turtle_charm'] }).allocatedAscendancyNodes).toEqual([]);
    const two: MetaProfile = { ...VETERAN, classAscendancyPoints: { titan: 2, necromancer: 0, mercenary: 0 } };
    expect(newRun('titan', { meta: two, ascendancy: 'warbringer', nodes: ['wb_turtle_charm', 'wb_anvils_weight'] }).allocatedAscendancyNodes).toEqual(['wb_turtle_charm']);
    expect(newRun('titan', { ascendancy: 'lich', nodes: ['li_eternal_life'] }).ascendancyId).toBeNull();
  });
  it('pays shards by the Section 3.5 formula', () => {
    const run = newRun('titan', { tier: 2 });
    run.stats = { ...run.stats, floorsCleared: 45, elitesSlain: 4, bossesSlain: 3 };
    expect(runShards(run, true)).toBe(Math.floor((45 * 3 + 4 * 8 + 3 * 25 + 60) * 1.5));
    expect(runShards(run, false)).toBe(Math.floor((45 * 3 + 4 * 8 + 3 * 25) * 1.5));
  });
  it('Endless waves never pay the same shards twice', () => {
    const first = lastBlow(1);
    let state = first.state;
    let paid = first.metaDelta!.shards;
    const kill = () => {
      state = structuredClone(state);
      const enemy = foe(state);
      state.combat!.enemies = [{ ...enemy, hp: 1, guard: 0, energyShield: 0, armor: 0, evasion: 0, rareMods: [], resistances: { Physical: 0, Fire: 0, Cold: 0, Lightning: 0, Chaos: 0 } }];
      state.combat!.player.energy = 9;
      const c = give(state, 't_heavy_strike');
      const r = stepRun(state, { type: 'PLAY_CARD', instanceId: c.instanceId, targetEnemyId: enemy.id }, META);
      state = stepRun(r.state, { type: 'FINISH_REWARD' }, META).state;
      return stepRun(r.state, { type: 'FINISH_REWARD' }, META).metaDelta;
    };
    state = stepRun(state, { type: 'ENTER_ENDLESS_WAVE' }, META).state;
    for (let f = 1; f <= 3; f++) {
      state = stepRun(state, { type: 'MOVE_TO_NODE', nodeId: `w1f${f}` }, META).state;
      expect(state.phase).toBe('combat');
      paid += kill()?.shards ?? 0;
    }
    expect(state.phase).toBe('endless_choice');
    const end = stepRun(state, { type: 'CONCLUDE_RUN' }, META);
    expect(end.state.phase).toBe('game_over');
    expect(end.metaDelta).toMatchObject({ shards: 0, endlessWave: 1 });
    expect(paid).toBe(runShards(end.state, true));
  });
  it('Atlas Archive needs shards and prerequisites, and changes later runs', () => {
    let meta: MetaProfile = { ...createMeta(), atlasShards: 1000 };
    expect(whyCannotUnlock(meta, 'satchel_2')).toMatch(/Requires/);
    expect(unlockArchive(meta, 'satchel_2')).toBe(meta);
    for (const id of ['satchel_1', 'satchel_2', 'satchel_3', 'respec_wells', 'pool_1', 'pool_2', 'pool_3', 'biome_1b', 'biome_2b', 'biome_3b']) meta = unlockArchive(meta, id);
    expect(meta.atlasShards).toBe(1000 - 645);
    const run = newRun('titan', { meta });
    expect(run.currencies).toMatchObject({ transmute: 1, jeweller: 1, vaal: 1 });
    expect(run.passiveTree.freeRespecsRemaining).toBe(2);
    const biomes = new Set(Array.from({ length: 30 }, (_, i) => newRun('titan', { meta, seed: `b${i}` }).biomeVariant));
    expect(biomes).toEqual(new Set(['A', 'B']));
  });
});
