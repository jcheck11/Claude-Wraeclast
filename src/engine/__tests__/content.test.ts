import { describe, expect, it } from 'vitest';
import { CONTENT_BUDGET, validateContent, validatePassiveGraph, cardSchema } from '../../content/schema';
import { ALL_CARDS } from '../../content/cards';
import { AILMENT_INFO, cardGlossary, cardLines, enemyMoveText, STATUS_INFO, supportLine } from '../describe';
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

describe('card glossary', () => {
  it('explains every status, ailment and keyword a card face mentions', () => {
    const run = newRun('titan');
    const terms = [...Object.values(STATUS_INFO).map((i) => i.name), ...(['ignite', 'bleed', 'poison'] as const).map((a) => AILMENT_INFO[a].name), 'Retain', 'Exhaust', 'Innate'];
    for (const def of ALL_CARDS) {
      const card = createCard(run, def.id);
      const names = cardGlossary(card).map((g) => g.name);
      const applied = cardLines(card).filter((l) => /^(Apply|Gain|Retain|Exhaust|Innate)/.test(l)).join(' ');
      for (const t of terms) if (new RegExp(`(Apply|Gain) ${t}\\b`).test(applied) || (['Retain', 'Exhaust', 'Innate'].includes(t) && new RegExp(`^${t}\\b`, 'm').test(cardLines(card).join('\n')))) expect(names, `${def.id}: ${t}`).toContain(t);
    }
  });
});
