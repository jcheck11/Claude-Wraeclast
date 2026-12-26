import { expect, it } from 'vitest';
import { fuzzClass } from './fuzzkit';

it('mercenary survives random play in every phase', () => {
  expect(() => fuzzClass('mercenary', 40)).not.toThrow();
}, 60000);
