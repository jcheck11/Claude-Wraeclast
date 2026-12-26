import { describe, expect, it } from 'vitest';
import { CONTENT_BUDGET, validateContent, validatePassiveGraph, cardSchema } from '../../content/schema';
import { ALL_CARDS } from '../../content/cards';
import { cardLines, enemyMoveText, supportLine } from '../describe';
import { SUPPORTS } from '../../content/supports';
import { Enemies } from '../../content';
import { createCard } from '../loot';
import { newRun } from './testkit';

describe('content', () => {
  it('passes every schema, cross reference and graph check', () => {
    expect(validateContent()).toEqual([]);
    expect(validatePassiveGraph()).toEqual([]);
  });
  it.each(Object.entries(CONTENT_BUDGET))('%s meets its budget', (_label, [actual, expected]) => {
    expect(actual()).toBe(expected);
  });
  it('rejects malformed content', () => {
    expect(cardSchema.safeParse({ ...ALL_CARDS[0], cost: -1 }).success).toBe(false);
    expect(cardSchema.safeParse({ ...ALL_CARDS[0], tags: ['Nonsense'] }).success).toBe(false);
  });
  it('has readable rules text for every card, support and enemy move', () => {
    const run = newRun('titan');
    for (const def of ALL_CARDS) {
      const lines = cardLines(createCard(run, def.id));
      expect(lines.length, def.id).toBeGreaterThan(0);
      for (const l of lines) expect(l, def.id).not.toMatch(/undefined|NaN|\[object/);
    }
    for (const s of SUPPORTS) expect(supportLine(s)).toBeTruthy();
    for (const e of Enemies.all) for (const m of e.moves) expect(enemyMoveText(m), `${e.id}.${m.id}`).toMatch(/^[^_]+$/);
  });
});
