import { expect, it } from 'vitest';
import { fuzzClass } from './fuzzkit';

it('necromancer survives random play in every phase', () => {
  expect(() => fuzzClass('necromancer', 40)).not.toThrow();
}, 60000);
