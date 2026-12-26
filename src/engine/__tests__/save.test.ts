import { describe, expect, it } from 'vitest';
import { createMeta } from '../meta';
import { deserializeMeta, deserializeRun, exportBundle, importBundle, serializeMeta, serializeRun } from '../save';
import { stepRun } from '../run';
import { mulberry32 } from '../rng';
import { craftWaystone } from '../waystone';
import { legalActions, META, newRun, VETERAN } from './testkit';
import type { RunState } from '../types';

describe('save files', () => {
  it('round-trips through every phase a run passes, and plays on identically', () => {
    const phases = new Set<string>();
    for (const [i, cls] of (['titan', 'necromancer', 'mercenary'] as const).entries()) {
      for (let seed = 0; seed < 6; seed++) {
        const rand = mulberry32(seed * 7 + i);
        let run: RunState = newRun(cls, { seed: `save${seed}` });
        run = { ...run, hp: 900, baseMaxHp: 900, maxHp: 900 };
        for (let n = 0; n < 260 && run.phase !== 'game_over'; n++) {
          if (!phases.has(run.phase) || n % 20 === 0) {
            const back = deserializeRun(serializeRun(run));
            expect(back, back.ok ? '' : back.error).toEqual({ ok: true, value: run });
          }
          phases.add(run.phase);
          const list = run.phase === 'ancient_intro' ? [] : legalActions(run);
          const action = run.phase === 'ancient_intro' ? null : list[Math.floor(rand() * list.length)];
          if (!action) { run = { ...run, phase: 'map' }; continue; }
          const live = stepRun(run, action, META);
          if (n % 10 === 0) {
            const reloaded = deserializeRun(serializeRun(run));
            if (reloaded.ok) expect(stepRun(reloaded.value, action, META)).toEqual(live);
          }
          run = live.state;
        }
      }
    }
    for (const p of ['ancient_intro', 'map', 'combat', 'reward', 'event', 'campfire']) expect(phases).toContain(p);
  });
  it('round-trips the profile and an export bundle', () => {
    const meta = craftWaystone({ ...VETERAN, atlasShards: 99, unlockedArchiveIds: ['pool_1'] }, 7, 'vaal');
    expect(deserializeMeta(serializeMeta(meta))).toEqual({ ok: true, value: meta });
    const run = newRun('necromancer');
    expect(importBundle(exportBundle(meta, run))).toEqual({ ok: true, value: { game: 'wraeclast-spire', meta, run } });
    expect(importBundle(exportBundle(meta, null))).toMatchObject({ ok: true, value: { run: null } });
  });
  it('rejects damaged or foreign data with a readable reason', () => {
    const run = newRun('titan');
    const broken = (f: (r: RunState) => void): string => { const c = structuredClone(run); f(c); return serializeRun(c); };
    expect(deserializeRun('{oops')).toMatchObject({ ok: false, error: 'This is not valid JSON.' });
    expect(deserializeRun('null').ok).toBe(false);
    expect(deserializeRun(broken((r) => { r.deck[0].defId = 'gone'; }))).toMatchObject({ ok: false, error: 'deck.0.defId: unknown card "gone"' });
    expect(deserializeRun(broken((r) => { r.schemaVersion = 99; })).ok).toBe(false);
    expect(deserializeRun(broken((r) => { r.passiveTree.allocatedShared = ['x']; })).ok).toBe(false);
    expect(deserializeMeta(JSON.stringify({ ...createMeta(), highestTierCleared: 99 })).ok).toBe(false);
    expect(importBundle('{"a":1}')).toMatchObject({ ok: false, error: 'This file is not a Wraeclast Spire save.' });
    expect(importBundle('[]').ok).toBe(false);
  });
});
