import { expect, it } from 'vitest';
import { fuzzClass } from './fuzzkit';

it('titan survives random play in every phase', () => {
  expect(() => fuzzClass('titan', 40)).not.toThrow();
}, 60000);
