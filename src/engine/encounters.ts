import { Enemies } from '../content';
import { ELITE_ENEMIES, RARE_MODS, STANDARD_ENEMIES, BOSS_ENEMIES } from '../content/enemies';
import { rollIntent } from './combat';
import { globalModifiers, statTotals, moreMult, waystoneValue } from './modifiers';
import { pick, randInt, sample, streamFn } from './rng';
import { tierScaling } from './waystone';
import type { EnemyDef, EnemyState, RunState } from './types';

/** Endless Delve scaling: +20% enemy HP and +12% enemy damage per wave. */
export const ENDLESS_HP_PER_WAVE = 0.2;
export const ENDLESS_DAMAGE_PER_WAVE = 0.12;

export function spawnEnemy(run: RunState, def: EnemyDef, rareMods: string[] = []): EnemyState {
  const rand = streamFn(run.rng, 'combat');
  const tier = tierScaling(run.waystone.tier);
  const hpMult = tier.hpMult * (1 + ENDLESS_HP_PER_WAVE * run.endlessWave);
  const maxHp = Math.round(randInt(rand, def.hp[0], def.hp[1]) * hpMult);
  const es = Math.round((def.energyShield ?? 0) * hpMult + (maxHp * waystoneValue(run, 'enemyEsPct')) / 100);
  const res = waystoneValue(run, 'enemyRes');
  const r = def.resistances;
  const enemy: EnemyState = {
    id: `e${run.nextInstanceId++}`, defId: def.id, name: def.name, tier: def.tier, hp: maxHp, maxHp,
    guard: def.tier === 'standard' ? 0 : waystoneValue(run, 'eliteBossGuard'), energyShield: es, maxEnergyShield: es,
    armor: def.armor + waystoneValue(run, 'enemyArmor') + (rareMods.includes('rm_armored') ? 12 : 0),
    resistances: { Physical: 0, Fire: (r.Fire ?? 0) + res, Cold: (r.Cold ?? 0) + res + (rareMods.includes('rm_frostweaver') ? 30 : 0), Lightning: (r.Lightning ?? 0) + res, Chaos: (r.Chaos ?? 0) + res },
    ailmentThreshold: def.ailmentThreshold * hpMult * (1 + waystoneValue(run, 'ailmentThreshold') / 100) * moreMult(statTotals(globalModifiers(run, 1), 'enemyThreshold').more),
    damageMult: tier.damageMult * (1 + ENDLESS_DAMAGE_PER_WAVE * run.endlessWave),
    evasion: 0, stunBuildup: 0, freezeBuildup: 0, electrocuteBuildup: 0,
    locks: { stun: false, freeze: false, electrocute: false }, immunity: { stun: 0, freeze: 0, electrocute: 0 },
    statuses: [], dots: [], doom: 0, rareMods, phaseIndex: 0,
    // Packs start out of step with each other instead of attacking in unison.
    moveCursor: def.tier === 'standard' ? randInt(rand, 0, def.phases[0].sequence.length - 1) : 0,
    intentId: '', implodedThisTurn: false,
  };
  rollIntent(enemy, []);
  return enemy;
}

/** Composition budget by map row: small packs early, full packs late. */
export function encounterBudget(row: number, roll: number): number {
  if (row <= 3) return roll < 0.5 ? 2 : 3;
  if (row <= 8) return roll < 0.5 ? 3 : 4;
  return roll < 0.55 ? 4 : 5;
}

export function rollStandardEncounter(run: RunState, row: number): EnemyState[] {
  const rand = streamFn(run.rng, 'combat');
  const pool = STANDARD_ENEMIES.filter((e) => e.act === run.act && e.biome === run.biomeVariant);
  let budget = encounterBudget(row, rand());
  const picked: EnemyDef[] = [];
  while (budget > 0 && picked.length < 4) {
    const fits = pool.filter((e) => e.size <= budget);
    const def = pick(rand, fits);
    picked.push(def);
    budget -= def.size;
  }
  return picked.map((d) => spawnEnemy(run, d));
}

export function rollEliteEncounter(run: RunState): EnemyState[] {
  const rand = streamFn(run.rng, 'combat');
  const def = pick(rand, ELITE_ENEMIES.filter((e) => e.act === run.act));
  const count = randInt(rand, 1, 2) + tierScaling(run.waystone.tier).extraRareMods;
  return [spawnEnemy(run, def, sample(rand, RARE_MODS, count).map((m) => m.id))];
}

export function rollBossEncounter(run: RunState): EnemyState[] {
  const pool = BOSS_ENEMIES.filter((b) => b.act === run.act);
  const def = run.endlessWave > 0 ? pick(streamFn(run.rng, 'combat'), pool) : pool.find((b) => b.biome === run.biomeVariant) ?? pool[0];
  return [spawnEnemy(run, Enemies.get(def.id))];
}
