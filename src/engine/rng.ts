import type { RngStreamName, RngStreams } from './types';

/** FNV-1a 32-bit string hash. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** One mulberry32 step: returns the advanced state and a float in [0, 1). */
export function mulberry32Step(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { state: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

/** Standalone generator closure (procedural art, waystone rolls). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    const r = mulberry32Step(state);
    state = r.state;
    return r.value;
  };
}

export function createRngStreams(seed: string): RngStreams {
  return {
    seed,
    map: hashString(`${seed}|map`),
    loot: hashString(`${seed}|loot`),
    combat: hashString(`${seed}|combat`),
    event: hashString(`${seed}|event`),
  };
}

/** Advances one serialized stream in place. */
export function roll(rng: RngStreams, stream: RngStreamName): number {
  const r = mulberry32Step(rng[stream]);
  rng[stream] = r.state;
  return r.value;
}

export type RandomFn = () => number;
export const streamFn = (rng: RngStreams, stream: RngStreamName): RandomFn => () => roll(rng, stream);

export const randInt = (rand: RandomFn, min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
export const chance = (rand: RandomFn, pct: number): boolean => rand() * 100 < pct;

export function pick<T>(rand: RandomFn, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick() called with an empty list');
  return items[Math.floor(rand() * items.length)];
}

export function shuffle<T>(rand: RandomFn, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function pickWeighted<T>(rand: RandomFn, entries: readonly (readonly [T, number])[]): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [item, w] of entries) {
    r -= w;
    if (r < 0) return item;
  }
  return entries[entries.length - 1][0];
}

/** Draws up to `count` distinct items. */
export function sample<T>(rand: RandomFn, items: readonly T[], count: number): T[] {
  return shuffle(rand, [...items]).slice(0, count);
}
