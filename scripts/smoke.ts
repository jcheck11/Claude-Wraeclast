/**
 * Browser smoke check (Section 9.3, gate 6), run against the production build in dist/.
 *   npm run build && npm run smoke              headless Chromium
 *   npm run smoke -- --shots <dir>              also saves screenshots
 *
 * It finds a seed the bot wins headlessly, then plays that same run in the browser through real
 * clicks and key presses, one page per Act so it finishes in about a minute. After every action the game saved by the page must equal the headless
 * engine's state, value for value. Needs Playwright (`npm i -g playwright`, or any NODE_PATH install).
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import type { AddressInfo } from 'node:net';
import { Cards, Passives } from '../src/content';
import { applyMetaDelta, createMeta } from '../src/engine/meta';
import { weaponPoints, whyCannotAllocate } from '../src/engine/passiveTree';
import { createRun, stepRun } from '../src/engine/run';
import { deserializeMeta, exportBundle, META_KEY, RUN_KEY, serializeRun } from '../src/engine/save';
import type { ClassId, GameAction, MetaProfile, RunState, VisualEvent } from '../src/engine/types';
import { rollWaystone } from '../src/engine/waystone';
import { chooseAction } from './bot';

/* ---- The slice of Playwright used here ---- */
interface Locator { click(o?: { position?: { x: number; y: number }; timeout?: number }): Promise<void>; count(): Promise<number>; getAttribute(n: string): Promise<string | null>; first(): Locator; innerText(): Promise<string> }
interface Page {
  goto(url: string): Promise<unknown>; reload(): Promise<unknown>; click(s: string, o?: { position?: { x: number; y: number }; timeout?: number }): Promise<void>; fill(s: string, v: string): Promise<void>; locator(s: string): Locator;
  waitForSelector(s: string, o?: { state?: 'visible' | 'detached' | 'attached'; timeout?: number }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>; waitForFunction(f: string, arg?: unknown, o?: { timeout?: number }): Promise<unknown>;
  evaluate<T>(f: string): Promise<T>; screenshot(o: { path: string }): Promise<unknown>; keyboard: { press(k: string): Promise<void> }; mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void> };
  on(e: 'console', f: (m: { type(): string; text(): string }) => void): void; on(e: 'pageerror', f: (x: Error) => void): void; on(e: 'request', f: (r: { url(): string }) => void): void; setDefaultTimeout(ms: number): void;
}
interface Browser { newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor?: number }): Promise<Page>; close(): Promise<void> }
interface Playwright { chromium: { launch(): Promise<Browser> } }

/* ---- Player policy: the bot, limited to what a person can do in the UI ---- */
function policy(run: RunState): GameAction | null {
  const t = run.passiveTree;
  // Spend early points on both Weapon Sets as well as Shared, to exercise all three.
  if (run.phase === 'map' && t.allocatedShared.length >= 3 && weaponPoints(t) < 2 && t.unspentPoints > 0) {
    const node = Passives.all.find((n) => n.kind !== 'keystone' && whyCannotAllocate(t, n.id, 'set1') === null);
    if (node) return { type: 'ALLOCATE_PASSIVE', nodeId: node.id, mode: 'set1' };
  }
  const r = run.pendingReward;
  // The Reward screen collects gold and orbs on Continue, so hide them from the bot.
  const view = r && (run.phase === 'reward' || run.phase === 'treasure') ? { ...run, pendingReward: { ...r, gold: 0, currencies: [] } } : run;
  const a = chooseAction(view);
  return a?.type === 'CLAIM_REWARD' && a.kind === 'skip' ? { type: 'FINISH_REWARD' } : a;
}

interface Coverage { won: boolean; locks: Set<string>; socketedPlays: number; vaal: boolean; orbs: Set<string>; modes: Set<string>; actions: GameAction[]; /** Index of each Act's first action and the run at that point. */ acts: { from: number; run: RunState }[] }
const coverage = (): Coverage => ({ won: false, locks: new Set(), socketedPlays: 0, vaal: false, orbs: new Set(), modes: new Set(), actions: [], acts: [] });
function rehearse(seed: string, classId: ClassId, meta: MetaProfile): Coverage {
  let run = createRun({ seed, classId, ascendancyId: null, ascendancyNodes: [], waystone: rollWaystone(meta, 0).config }, meta);
  const cov = coverage();
  while (run.phase !== 'game_over' && run.phase !== 'victory' && cov.actions.length < 5000) {
    if (run.act > cov.acts.length) cov.acts.push({ from: cov.actions.length, run });
    const a = policy(run);
    if (!a) throw new Error(`no action in ${run.phase}`);
    note(cov, run, a);
    const step = stepRun(run, a, meta);
    if (step.state === run) throw new Error(`illegal ${JSON.stringify(a)}`);
    events(cov, step.events);
    cov.actions.push(a);
    run = step.state;
  }
  cov.won = run.phase === 'victory';
  return cov;
}
function note(cov: Coverage, run: RunState, a: GameAction): void {
  if (a.type === 'PLAY_CARD' && (run.combat?.hand.find((c) => c.instanceId === a.instanceId)?.socketedSupportIds.length ?? 0) > 0) cov.socketedPlays++;
  if (a.type === 'ALLOCATE_PASSIVE') cov.modes.add(a.mode);
  if (a.type === 'APPLY_CURRENCY') { cov.orbs.add(a.orb); if (a.orb === 'vaal') cov.vaal = true; }
}
const events = (cov: Coverage, list: readonly VisualEvent[]): void => { for (const e of list) if (e.type === 'AILMENT_APPLIED' && e.triggered) cov.locks.add(e.ailment); };
const complete = (c: Coverage): boolean => c.won && c.vaal && c.orbs.size >= 3 && c.socketedPlays > 5 && c.modes.size === 3 && ['stun', 'freeze', 'electrocute'].every((l) => c.locks.has(l));

/* ---- Static server for dist/ ---- */
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const serve = (): Promise<{ url: string; close: () => void }> => new Promise((resolve) => {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    readFile(join('dist', path === '/' ? 'index.html' : path)).then((b) => { res.writeHead(200, { 'content-type': MIME[extname(path === '/' ? '.html' : path)] ?? (path === '/' ? 'text/html' : 'application/octet-stream') }); res.end(b); }, () => { res.writeHead(404); res.end(); });
  });
  server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, close: () => server.close() }));
});

/* ---- Main ---- */
const shots = ((i) => (i >= 0 ? process.argv[i + 1] : null))(process.argv.indexOf('--shots'));
const checks: string[] = [];
function check(ok: boolean, label: string): void {
  if (!ok) throw new Error(`FAIL  ${label}`);
  checks.push(label);
  console.log(`  PASS  ${label}`);
}

async function main(): Promise<void> {
  const meta0 = createMeta();
  const started = performance.now();
  let seed = '';
  let classId: ClassId = 'mercenary';
  let plan: Coverage | null = null;
  for (let i = 0; i < 400 && !plan; i++) {
    const s = `SMOKE${i}`;
    for (const c of ['mercenary', 'titan', 'necromancer'] as const) {
      const cov = rehearse(s, c, meta0);
      if (complete(cov) && !plan) { plan = cov; seed = s; classId = c; }
    }
  }
  if (!plan) throw new Error('No seed covers every requirement');
  console.log(`Replaying ${plan.actions.length} actions: ${classId}, seed ${seed} (found in ${((performance.now() - started) / 1000).toFixed(1)}s)`);

  let pw: Playwright;
  try {
    pw = createRequire(import.meta.url)('playwright') as Playwright;
  } catch {
    throw new Error('Playwright is not installed. Try: npm i -g playwright && NODE_PATH=$(npm root -g) npm run smoke');
  }
  const site = await serve();
  const browser = await pw.chromium.launch();
  try {
    const cov = coverage();
    const outcomes = await Promise.allSettled(plan.acts.map(async (_, act) => play(await browser.newPage({ viewport: { width: 1440, height: 810 } }), site.url, seed, classId, plan, act, meta0, cov)));
    for (const o of outcomes) if (o.status === 'rejected') throw o.reason;
    check(cov.socketedPlays > 0, `cards with socketed Support Gems played (${cov.socketedPlays})`);
    for (const l of ['stun', 'freeze', 'electrocute']) check(cov.locks.has(l), `${l} triggered in combat`);
    for (const m of ['shared', 'set1', 'set2']) check(cov.modes.has(m), `passive allocated: ${m}`);
    check(cov.orbs.size >= 3 && cov.vaal, `cards crafted with ${[...cov.orbs].join(', ')}`);
    check(cov.actions.length === plan.actions.length, `all ${plan.actions.length} actions matched the headless engine`);
    console.log(`\nSmoke check passed: ${checks.length} checks in ${((performance.now() - started) / 1000).toFixed(0)}s`);
  } finally {
    await browser.close();
    site.close();
  }
}

/** JSON with sorted keys: a reloaded save lists the same values in schema order. Also runs inside the page. */
function canonical(json: string | null): string {
  return JSON.stringify(JSON.parse(json ?? 'null'), (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}
/** Path of the first value where the engine and the page disagree. */
function firstDiff(want: unknown, got: unknown, path = 'save'): string {
  if (typeof want !== 'object' || typeof got !== 'object' || !want || !got) return want === got ? '' : `${path}: engine ${JSON.stringify(want)}, page ${JSON.stringify(got)}`;
  for (const k of new Set([...Object.keys(want), ...Object.keys(got)])) {
    const d = firstDiff((want as Record<string, unknown>)[k], (got as Record<string, unknown>)[k], `${path}.${k}`);
    if (d) return d;
  }
  return '';
}

async function play(page: Page, url: string, seed: string, classId: ClassId, plan: Coverage, act: number, meta0: MetaProfile, cov: Coverage): Promise<void> {
  const problems: string[] = [];
  const requests: string[] = [];
  page.setDefaultTimeout(6000);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  const shot = async (name: string): Promise<void> => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }); };
  const saved = (key: string): Promise<string | null> => page.evaluate(`localStorage.getItem(${JSON.stringify(key)})`);
  const profile = async (): Promise<MetaProfile> => { const m = deserializeMeta((await saved(META_KEY)) ?? ''); if (!m.ok) throw new Error(m.error); return m.value; };
  const seen = new Set<string>();
  const once = async (name: string): Promise<void> => { if (!seen.has(name)) { seen.add(name); await page.waitForTimeout(shots ? 450 : 0); await shot(name); } };

  const meta = applyMetaDelta(meta0, { classId, shards: 0, runStarted: true });
  const { from, run: opening } = plan.acts[act];
  const to = plan.acts[act + 1]?.from ?? plan.actions.length;
  const last = act === plan.acts.length - 1;
  let run = opening;
  await page.goto(url);
  await page.waitForSelector('[data-start]');
  if (act === 0) {
    await page.click(`[data-class=${classId}]`);
    await page.fill('[data-seed]', seed);
    await page.click('[data-start]');
    check((await saved(RUN_KEY)) === serializeRun(run), 'a run starts from the title screen');
  } else {
    // Later Acts begin through the save import in Settings.
    await page.keyboard.press('Escape');
    await page.fill('[data-save-text]', exportBundle(meta, run));
    await page.click('[data-import]');
    await page.click('[data-yes]');
    await page.click('[data-continue-run]');
    await page.click('button:text-is("Instant")');
    check(canonical(await saved(RUN_KEY)) === canonical(serializeRun(run)), `an exported Act ${act + 1} save imports`);
  }

  let combats = 0;
  let panel: string | null = null;
  const openPanel = async (id: 'tree' | 'bench' | null): Promise<void> => {
    if (panel === id) return;
    if (panel) await page.keyboard.press('Escape');
    if (id) await page.keyboard.press(id === 'tree' ? 't' : 'g');
    panel = id;
  };
  const bench = async (tab: 'card' | 'spirit' | 'equipment'): Promise<void> => { await openPanel('bench'); await page.click(`[data-tab=${tab}]`); };

  /** Performs one action through the interface. */
  const perform = async (a: GameAction, n: number): Promise<void> => {
    if (!['ALLOCATE_PASSIVE', 'REFUND_PASSIVE'].includes(a.type) && panel === 'tree') await openPanel(null);
    if (!['SOCKET_SUPPORT', 'TOGGLE_SPIRIT_CARD', 'APPLY_CURRENCY'].includes(a.type) && panel === 'bench') await openPanel(null);
    switch (a.type) {
      case 'PICK_ANCIENT_RELIC': await once(`ancient_act${run.act}`); return page.click(`[data-blessing=${a.relicId}]`);
      case 'MOVE_TO_NODE': await once(`map_act${run.act}`); return page.click(`[data-node-id="${a.nodeId}"]`);
      case 'PLAY_CARD': {
        const hand = run.combat!.hand;
        const i = hand.findIndex((c) => c.instanceId === a.instanceId);
        const foes = run.combat!.enemies;
        const targeted = Cards.get(hand[i].defId).targeting === 'enemy';
        if (i < 9 && n % 3 !== 0) await page.keyboard.press(String(i + 1));
        else {
          await page.mouse.move(700, 120); // step off any raised card, as a person would
          await page.click(`[data-instance="${a.instanceId}"]`, { position: { x: 62, y: 60 } });
        }
        if (targeted && foes.length > 1) await page.click(`[data-enemy-id="${a.targetEnemyId}"]`);
        return;
      }
      case 'USE_FLASK': return page.keyboard.press(a.slot === 'life_flask' ? 'q' : 'w');
      case 'DODGE_ROLL': return page.keyboard.press('r');
      case 'SWAP_WEAPON_SET': return page.keyboard.press('Tab');
      case 'END_TURN': return n % 2 ? page.click('[data-end-turn]') : page.keyboard.press('e');
      case 'CLAIM_REWARD':
        await once(`reward_${a.kind}`);
        return page.click(a.kind === 'card' ? `[data-reward-card="${a.id}"]` : a.kind === 'support' ? `[data-reward-gem=${a.id}]` : a.kind === 'equipment' ? '[data-reward-equip]' : `[data-reward-relic=${a.id}]`);
      case 'FINISH_REWARD':
        await page.click('[data-continue]');
        if ((await page.locator('[data-yes]').count()) > 0) await page.click('[data-yes]');
        return;
      case 'SOCKET_SUPPORT':
        await bench(a.targetKind); await page.click(`[data-bench-target="${a.targetId}"]`); await once('bench_socket');
        return page.click(`[data-gem=${a.supportId}]`);
      case 'TOGGLE_SPIRIT_CARD': await bench('spirit'); return page.click(`[data-spirit=${a.defId}]`);
      case 'APPLY_CURRENCY':
        await bench(a.targetKind); await page.click(`[data-bench-target="${a.targetId}"]`); await page.click(`[data-orb=${a.orb}]`);
        if (a.orb === 'vaal') { await once('bench_vaal'); await page.click('[data-yes]'); }
        return;
      case 'ALLOCATE_PASSIVE':
        await openPanel('tree'); await page.click(`[data-mode=${a.mode}]`); await page.fill('[data-search]', Passives.get(a.nodeId).name); await page.click(`[data-result=${a.nodeId}]`); await once(`tree_${a.mode}`);
        return page.click('[data-allocate]');
      case 'CAMPFIRE_ACTION': await once('campfire'); return page.click(a.choice === 'rest' ? '[data-rest]' : a.choice === 'craft_done' ? '[data-leave-fire]' : `[data-quest="${a.questCardId}"]`);
      case 'EVENT_CHOICE': await once('event'); return page.click(`[data-event-option="${a.optionIndex}"]`);
      case 'LEAVE_EVENT': case 'LEAVE_MERCHANT': return page.click('[data-continue]');
      case 'MERCHANT_BUY': await once('merchant'); return page.click(`[data-buy="${a.itemIndex}"]`);
      case 'MERCHANT_REMOVE_CARD': await page.click('[data-remove-card]'); return page.click(`[data-cut="${a.cardInstanceId}"]`);
      default: throw new Error(`smoke check cannot perform ${a.type}`);
    }
  };

  for (let n = from; n < to; n++) {
    const a = plan.actions[n];
    const step = stepRun(run, a, meta);
    try {
      await perform(a, n);
      await page.waitForFunction(`(${canonical})(localStorage.getItem(${JSON.stringify(RUN_KEY)})) === ${JSON.stringify(canonical(serializeRun(step.state)))}`);
    } catch (e) {
      await shot('failure');
      problems.push(`first difference: ${firstDiff(JSON.parse(serializeRun(step.state)), JSON.parse((await saved(RUN_KEY)) ?? 'null'))}`);
      throw new Error(`action ${n} ${JSON.stringify(a)} in ${run.phase} did not match the engine: ${e instanceof Error ? e.message.slice(0, 1500) : e}\n${problems.join('\n')}`);
    }
    note(cov, run, a);
    events(cov, step.events);
    cov.actions.push(a);
    if (run.phase === 'combat' && step.state.phase !== 'combat' && combats++ === 0 && act === 0) {
      check(step.state.phase === 'reward', 'a combat is cleared at 1x speed');
      // The first fight ran animated. The rest use Instant.
      await page.waitForSelector('[data-continue]');
      await page.click('button:text-is("Instant")');
    }
    // Mid-run reload: the run must resume exactly where it was.
    if (act === 0 && combats === 2 && step.state.phase === 'map' && !seen.has('reloaded')) {
      seen.add('reloaded');
      await page.reload();
      await page.click('[data-continue-run]');
      panel = null;
      check(canonical(await saved(RUN_KEY)) === canonical(serializeRun(step.state)), 'a run in progress survives a page reload');
    }
    if (step.state.phase === 'combat' && step.state.combat!.kind === 'boss' && step.state.combat!.turn === 2) await once(`boss_act${step.state.act}`);
    run = step.state;
  }

  check(combats > 3, `Act ${act + 1}: ${combats} combats cleared`);
  if (last) await victory();
  const outside = requests.filter((r) => !r.startsWith(url) && !r.startsWith('data:') && !r.startsWith('blob:'));
  check(outside.length === 0, `Act ${act + 1}: zero external requests (${requests.length} local)${outside.length ? `: ${outside[0]}` : ''}`);
  check(problems.length === 0, `Act ${act + 1}: no console errors${problems.length ? `: ${problems[0]}` : ''}`);

  async function victory(): Promise<void> {
    await page.waitForSelector('[data-result=victory]');
    await page.waitForTimeout(300);
    await shot('victory');
    const won = await profile();
    check(won.highestTierCleared === 0 && won.classAscendancyPoints[classId] === 2 && won.atlasShards > 0, `victory recorded: Tier 0 cleared, 2 Ascendancy points, ${won.atlasShards} Atlas Shards`);

    await page.reload();
    await page.waitForSelector('[data-start]');
    check(JSON.stringify(await profile()) === JSON.stringify(won), 'Waystone and Ascendancy progress persists across a reload');
    check((await page.locator('[data-highest]').getAttribute('data-highest')) === '0' && (await page.locator('[data-asc-points]').getAttribute('data-asc-points')) === '2', 'the title screen shows the restored progress');
    await page.click('[data-continue-run]');
    await page.click('[data-next-tier]');
    await page.click('[data-tier="1"]');
    await page.locator('[data-ascendancy]').first().click();
    await page.locator('[data-asc-node]').first().click();
    const before = (await profile()).atlasShards;
    await page.click('[data-craft=alter]');
    const crafted = await profile();
    check(crafted.atlasShards === before - 15, 'Waystone altered for 15 Atlas Shards');
    await shot('title_tier1');
    await page.reload();
    await page.waitForSelector('[data-start]');
    check(JSON.stringify((await profile()).waystoneDrafts) === JSON.stringify(crafted.waystoneDrafts) && (await page.locator('[data-asc-node][aria-pressed=true]').count()) === 1, 'the crafted Waystone and chosen Ascendancy survive a reload');
    await page.click('[data-start]');
    await page.waitForSelector('[data-blessing]');
    const hero = await page.locator('[data-hero]').getAttribute('data-hero');
    check(hero !== null && hero !== classId, `a Tier 1 run starts as ${hero}`);
  }
}

await main();
