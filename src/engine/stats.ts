import { CLASSES } from '../content/classes';
import { Spirits, Supports } from '../content';
import { flatStat, globalModifiers, hasFlag, scaleStat, waystoneValue } from './modifiers';
import type { DamageType, Modifier, RunState, WeaponSet } from './types';

export interface DerivedStats {
  maxHp: number;
  maxEs: number;
  maxEnergy: number;
  armor: number;
  resistances: Record<DamageType, number>;
  maxSpirit: number;
  maxAmmo: number;
  drawPerTurn: number;
  critChance: number;
  critMult: number;
}

export const BASE_ENERGY = 3;
export const BASE_DRAW = 5;
export const BASE_CRIT = 5;
export const MAX_HAND = 10;

export function deriveStats(run: RunState, set: WeaponSet = 1, mods: readonly Modifier[] = globalModifiers(run, set)): DerivedStats {
  const cls = CLASSES[run.classId];
  const bloodMagic = hasFlag(mods, 'bloodMagic');
  const rawEs = Math.floor(scaleStat(run.baseEs, mods, 'maxEs'));
  const battery = hasFlag(mods, 'eldritchBattery');
  const maxEnergy = bloodMagic ? 0 : BASE_ENERGY + flatStat(mods, 'maxEnergy') + (battery ? Math.max(1, Math.floor(rawEs / 25)) : 0);
  const elemental = flatStat(mods, 'resElemental');
  return {
    maxHp: hasFlag(mods, 'chaosInoculation') ? 1 : Math.max(1, Math.floor(scaleStat(run.baseMaxHp, mods, 'maxHp'))),
    maxEs: battery ? 0 : Math.max(0, rawEs),
    maxEnergy,
    armor: Math.floor(scaleStat(cls.armor, mods, 'armor')),
    resistances: {
      Physical: 0,
      Fire: elemental + flatStat(mods, 'resFire'),
      Cold: elemental + flatStat(mods, 'resCold'),
      Lightning: elemental + flatStat(mods, 'resLightning'),
      Chaos: hasFlag(mods, 'chaosInoculation') ? 100 : flatStat(mods, 'resChaos'),
    },
    maxSpirit: Math.max(0, cls.spirit + Math.floor(flatStat(mods, 'maxSpirit')) - waystoneValue(run, 'spiritTax')),
    maxAmmo: cls.maxAmmo > 0 ? cls.maxAmmo + Math.floor(flatStat(mods, 'maxAmmo')) : 0,
    drawPerTurn: BASE_DRAW + flatStat(mods, 'drawPerTurn'),
    critChance: hasFlag(mods, 'resoluteTechnique') ? 0 : BASE_CRIT + flatStat(mods, 'critChance'),
    critMult: 1.5 + flatStat(mods, 'critMult') / 100,
  };
}

export function spiritCost(run: RunState, spirit: RunState['spiritCards'][number], mods: readonly Modifier[] = globalModifiers(run, 1)): number {
  const base = Spirits.get(spirit.defId).spiritCost + spirit.socketedSupportIds.reduce((s, id) => s + Supports.get(id).spiritCostDelta, 0);
  return Math.floor(base * (1 - flatStat(mods, 'spiritCostLess') / 100));
}

export function reservedSpirit(run: RunState): number {
  const mods = globalModifiers(run, 1);
  return run.spiritCards.filter((s) => s.active).reduce((sum, s) => sum + spiritCost(run, s, mods), 0);
}

/**
 * Re-syncs cached derived fields after any build change. Current HP moves with Max HP in both
 * directions (never below 1), so respeccing cannot be used as a heal. Spirits that no longer fit are switched off, last first.
 */
export function syncDerived(run: RunState): void {
  const stats = deriveStats(run, 1);
  if (stats.maxHp !== run.maxHp) run.hp = Math.min(stats.maxHp, Math.max(1, run.hp + stats.maxHp - run.maxHp));
  run.maxHp = stats.maxHp;
  run.maxSpirit = stats.maxSpirit;
  for (let i = run.spiritCards.length - 1; i >= 0 && reservedSpirit(run) > run.maxSpirit; i--) run.spiritCards[i].active = false;
}
