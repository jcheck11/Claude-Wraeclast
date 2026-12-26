/**
 * Headless Monte Carlo balance simulator.
 *   npm run sim                 1,000 runs, enforces the Section 9.3 gates, exits 1 on failure
 *   npm run sim -- --runs 300   quicker sample while tuning (gates are reported but not enforced)
 *   npm run sim -- --verbose    adds a death breakdown
 * Work is sharded across CPU cores; results are identical for any worker count.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ascendanciesFor } from '../src/engine/ascendancy';
import { createMeta } from '../src/engine/meta';
import { createRun, stepRunInPlace } from '../src/engine/run';
import { rollWaystone } from '../src/engine/waystone';
import type { AscendancyId, ClassId, MetaProfile } from '../src/engine/types';
import { chooseAction } from './bot';

const CLASSES: ClassId[] = ['titan', 'necromancer', 'mercenary'];
const SCENARIOS = [{ tier: 0, points: 0 }, { tier: 3, points: 4 }, { tier: 8, points: 6 }] as const;
/** Strongest nodes first, as measured by single-node ablation at Tier 3. */
const NODE_PRIORITY: Record<AscendancyId, string[]> = {
  earthshaker: ['es_ancestral_aftershock', 'es_hulking_form', 'es_crushing_impacts', 'es_mysterious_lineage'],
  warbringer: ['wb_answered_call', 'wb_anvils_weight', 'wb_imploding_impacts', 'wb_turtle_charm'],
  lich: ['li_soulless_form', 'li_price_of_power', 'li_eternal_life', 'li_rupture_the_soul'],
  infernalist: ['in_loyal_hellhound', 'in_grinning_immolation', 'in_pyromantic_pact', 'in_altered_flesh'],
  tactician: ['ta_watch_how', 'ta_polish', 'ta_right_where', 'ta_solid_plan'],
  witchhunter: ['wh_pitiless_killer', 'wh_judge_jury', 'wh_sorcery_ward', 'wh_zealous_inquisition'],
};
/** Far above any legitimate run; tripping it means a loop. */
const MAX_ACTIONS = 20_000;
const MAX_TURNS = 200;

export interface RunResult {
  index: number;
  classId: ClassId;
  tier: number;
  floors: number;
  actsCleared: number;
  loopCaps: number;
  actions: number;
  failure?: string;
  killer?: string;
}

function profile(points: number): MetaProfile {
  const meta = createMeta();
  if (points === 0) return meta;
  return { ...meta, highestTierCleared: 14, classAscendancyPoints: { titan: points, necromancer: points, mercenary: points }, unlockedArchiveIds: [] };
}

export function simulateRun(index: number): RunResult {
  const scenario = SCENARIOS[index % SCENARIOS.length];
  const classId = CLASSES[Math.floor(index / SCENARIOS.length) % CLASSES.length];
  const meta = { ...profile(scenario.points), totalRuns: index };
  const asc = ascendanciesFor(classId)[Math.floor(index / 9) % 2].id;
  const result: RunResult = { index, classId, tier: scenario.tier, floors: 0, actsCleared: 0, loopCaps: 0, actions: 0 };
  let lastAction = '';
  try {
    const run = createRun({ seed: `sim-${index}`, classId, ascendancyId: scenario.points > 0 ? asc : null, ascendancyNodes: NODE_PRIORITY[asc], waystone: rollWaystone(meta, scenario.tier).config }, meta);
    let facing = '';
    while (run.phase !== 'game_over') {
      const action = chooseAction(run);
      if (!action) throw new Error(`softlock: no action in phase ${run.phase}`);
      lastAction = JSON.stringify(action);
      if (run.combat) facing = run.combat.enemies.map((e) => e.name).join(' + ') || facing;
      const step = stepRunInPlace(run, action);
      if (!step) throw new Error(`softlock: illegal action in phase ${run.phase}`);
      result.loopCaps += step.events.filter((e) => e.type === 'LOOP_CAP_REACHED').length;
      if (++result.actions > MAX_ACTIONS) throw new Error('infinite loop: action limit');
      if ((run.combat?.turn ?? 0) > MAX_TURNS) throw new Error('softlock: combat never ends');
      if (!Number.isFinite(run.hp) || !Number.isFinite(run.gold)) throw new Error('state corrupted: non-finite number');
    }
    result.floors = run.stats.floorsCleared;
    result.actsCleared = Math.min(3, run.victoryClaimed ? 3 : run.stats.bossesSlain);
    if (!run.victoryClaimed) result.killer = `Act ${run.act}: ${facing}`;
  } catch (e) {
    result.failure = `${e instanceof Error ? e.message : String(e)} (last action ${lastAction})`;
  }
  return result;
}

const pct = (n: number, d: number): number => (d === 0 ? 0 : (n / d) * 100);
const show = (n: number): string => `${n.toFixed(1).padStart(5)}%`;

function report(results: RunResult[], enforce: boolean, verbose: boolean, seconds: number): boolean {
  console.log(`\nWraeclast Spire balance simulation: ${results.length} runs in ${seconds.toFixed(1)}s\n`);
  console.log('Scenario             Runs   Act 1    Act 2    Act 3    Avg floors');
  const line = (label: string, list: RunResult[]): void => {
    const act = (n: number): string => show(pct(list.filter((r) => r.actsCleared >= n).length, list.length));
    console.log(`${label.padEnd(20)} ${String(list.length).padStart(4)}  ${act(1)}   ${act(2)}   ${act(3)}   ${(list.reduce((s, r) => s + r.floors, 0) / Math.max(1, list.length)).toFixed(1).padStart(6)}`);
  };
  for (const s of SCENARIOS) {
    const list = results.filter((r) => r.tier === s.tier);
    line(`Tier ${s.tier} (${s.points} asc pts)`, list);
    for (const c of CLASSES) line(`  ${c}`, list.filter((r) => r.classId === c));
  }
  if (verbose) {
    for (const s of SCENARIOS) {
      const deaths = new Map<string, number>();
      for (const r of results) if (r.tier === s.tier && r.killer) deaths.set(r.killer, (deaths.get(r.killer) ?? 0) + 1);
      console.log(`\nTier ${s.tier} deaths:`);
      for (const [k, v] of [...deaths].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`  ${String(v).padStart(3)}  ${k}`);
    }
  }
  const rate = (tier: number, act: number): number => {
    const list = results.filter((r) => r.tier === tier);
    return pct(list.filter((r) => r.actsCleared >= act).length, list.length);
  };
  const failures = results.filter((r) => r.failure);
  const within = (v: number, lo: number, hi: number): boolean => v >= lo && v <= hi;
  const gates: [string, boolean, string][] = [
    ['0 exceptions, softlocks or infinite loops', failures.length === 0, `${failures.length} failures`],
    ['Tier 0 Act 1 clear rate 60-85%', within(rate(0, 1), 60, 85), show(rate(0, 1))],
    ['Tier 0 Act 3 clear rate 20-45%', within(rate(0, 3), 20, 45), show(rate(0, 3))],
    ['Tier 3 Act 3 clear rate 15-35%', within(rate(3, 3), 15, 35), show(rate(3, 3))],
  ];
  console.log('\nAcceptance gates');
  for (const [label, ok, value] of gates) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(44)} ${value}`);
  console.log(`  info  loop cap (${50}) tripped and contained: ${results.reduce((s, r) => s + r.loopCaps, 0)} times`);
  for (const f of failures.slice(0, 10)) console.log(`  run ${f.index} (${f.classId} T${f.tier}): ${f.failure}`);
  const ok = gates.every((g) => g[1]);
  if (!enforce) console.log('\nSample size differs from 1,000 runs: gates are informational.');
  return ok || !enforce;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const flag = (name: string, fallback: number): number => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : fallback;
  };
  const runs = flag('runs', 1000);
  const offset = flag('offset', 0);
  const workers = Math.max(1, Math.min(flag('workers', availableParallelism()), runs));
  const started = performance.now();
  const shards = await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<RunResult[]>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, SIM_WORKER: JSON.stringify({ runs, offset, workers, w }) } });
    let received: RunResult[] | null = null;
    child.on('message', (m) => { received = m as RunResult[]; });
    child.on('error', reject);
    child.on('exit', (code) => (received ? resolve(received) : reject(new Error(`worker ${w} exited with code ${code} before reporting`))));
  })));
  const results = shards.flat().sort((a, b) => a.index - b.index);
  if (results.length !== runs) throw new Error(`expected ${runs} results, got ${results.length}`);
  if (!report(results, runs >= 1000, args.includes('--verbose'), (performance.now() - started) / 1000)) process.exitCode = 1;
}

if (process.env.SIM_WORKER) {
  const { runs, offset, workers, w } = JSON.parse(process.env.SIM_WORKER) as { runs: number; offset: number; workers: number; w: number };
  const out: RunResult[] = [];
  for (let i = offset + w; i < offset + runs; i += workers) out.push(simulateRun(i));
  process.send!(out, () => process.disconnect());
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
