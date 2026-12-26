import { produce } from 'immer';
import { Affixes, Cards, Events, Items, Relics, Spirits } from '../content';
import { ANCIENTS } from '../content/ancients';
import { ARCHIVE } from '../content/archive';
import { CLASSES } from '../content/classes';
import { EVENTS } from '../content/events';
import { SPIRITS } from '../content/spiritSkills';
import { legalAscendancy } from './ascendancy';
import { cardTags, isCraftable, isQuest, supportIllegalReason } from './cards';
import { dodgeRoll, endTurn, gainFlaskCharges, playCard, startCombat, swapWeaponSet, useFlask, type FlaskUse } from './combat';
import { applyOrb, CURRENCY_IDS, whyCannotCraft, type CraftTarget } from './crafting';
import { increasedMult, globalModifiers, flatStat, statTotals, waystoneValue } from './modifiers';
import { rollBossEncounter, rollEliteEncounter, rollStandardEncounter } from './encounters';
import { CLASS_CARDS, createCard, createCorruptedCard, randomCardOfTier, rollCards, rollCurrency, rollEquipment, rollSupports, rollUnique } from './loot';
import { generateActMap, generateEndlessMap, reachableNodes } from './mapGen';
import { runShards } from './meta';
import { allocate, createPassiveTree, refund, whyCannotAllocate, whyCannotRefund } from './passiveTree';
import { chance, createRngStreams, pick, randInt, sample, shuffle, streamFn } from './rng';
import { deriveStats, reservedSpirit, spiritCost, syncDerived } from './stats';
import { lootMult } from './waystone';
import type {
  AscendancyId, CardInstance, ClassId, CurrencyId, EnemyState, EncounterKind, EquipmentItem, EventOptionDef, GameAction, MerchantItem,
  MetaDelta, MetaProfile, PickupEffect, RunState, StepResult, VisualEvent, WaystoneConfig,
} from './types';

export const SCHEMA_VERSION = 1;
export const SPIRIT_SOCKETS = 2;
export const RESPECS_PER_CAMPFIRE = 3;
export const FREE_RESPECS_PER_ACT = 2;
export const ACT_HEAL_PCT = 35;
export const REST_HEAL_PCT = 30;

export interface RunConfig {
  seed: string;
  classId: ClassId;
  ascendancyId: AscendancyId | null;
  ascendancyNodes: string[];
  waystone: WaystoneConfig;
}

/** Mutable context for one reducer step. */
interface Step { run: RunState; events: VisualEvent[]; delta: MetaDelta | null }

/* ------------------------------------------------------------------ */
/* Run creation                                                        */
/* ------------------------------------------------------------------ */

export function createRun(cfg: RunConfig, meta: MetaProfile): RunState {
  const cls = CLASSES[cfg.classId];
  const asc = legalAscendancy(meta, cfg.classId, cfg.waystone.tier, cfg.ascendancyId, cfg.ascendancyNodes);
  const archiveIds = [...meta.unlockedArchiveIds];
  const run: RunState = {
    schemaVersion: SCHEMA_VERSION, phase: 'ancient_intro', rng: createRngStreams(cfg.seed), classId: cfg.classId,
    ascendancyId: asc.id, allocatedAscendancyNodes: asc.nodes, waystone: { ...cfg.waystone, modifierIds: [...cfg.waystone.modifierIds] },
    act: 1, biomeVariant: 'A', floor: 0, endlessWave: 0, gold: 60, hp: cls.hp, maxHp: cls.hp, baseMaxHp: cls.hp, baseEs: cls.es, maxSpirit: cls.spirit,
    deck: [], supportInventory: [cls.startingSupport], spiritCards: cls.startingSpirits.map((defId) => ({ defId, active: false, socketedSupportIds: [] })),
    equipment: {}, currencies: { transmute: 0, augment: 0, regal: 0, chaos: 0, jeweller: 0, vaal: 0 }, relicIds: [],
    passiveTree: createPassiveTree(cfg.classId, archiveIds.includes('respec_wells') ? FREE_RESPECS_PER_ACT : 0),
    map: { nodes: [], currentNodeId: null, visited: [] }, combat: null, pendingReward: null, activeEvent: null, merchantState: null, campfire: null,
    ancientId: null, seenEventIds: [], cardRemovals: 0, nextInstanceId: 1, archiveIds, shardsAwarded: 0, victoryClaimed: false,
    stats: { elitesSlain: 0, bossesSlain: 0, cardsPlayed: 0, totalDamageDealt: 0, floorsCleared: 0 },
  };
  for (const def of CLASS_CARDS[cfg.classId]) for (let i = 0; i < (def.starter ?? 0); i++) run.deck.push(createCard(run, def.id));
  for (const [slot, defId] of [['life_flask', 'b_life_flask'], ['utility_flask', 'b_granite_flask']] as const) {
    const flask = Items.get(defId).flask!;
    run.equipment[slot] = { instanceId: `i${run.nextInstanceId++}`, defId, name: Items.get(defId).name, slot, rarity: 'Normal', affixes: [], corrupted: false, charges: flask.charges, maxCharges: flask.charges, chargesPerUse: flask.perUse };
  }
  if (archiveIds.includes('satchel_1')) run.currencies.transmute++;
  if (archiveIds.includes('satchel_2')) run.currencies.jeweller++;
  if (archiveIds.includes('satchel_3')) run.currencies.vaal++;
  if (cfg.waystone.startingBonus === 'corrupted_3socket_card') run.deck.push(createCorruptedCard(run));
  if (cfg.waystone.startingBonus === 'unique_gear') equipItem(run, rollUnique(run));
  syncDerived(run);
  run.hp = run.maxHp;
  // Signature Spirits start active when they fit.
  for (const s of run.spiritCards) if (whyCannotToggleSpirit(run, s.defId) === null) s.active = true;
  beginAct(run, 1);
  return run;
}

function beginAct(run: RunState, act: 1 | 2 | 3): void {
  const mapRand = streamFn(run.rng, 'map');
  run.act = act;
  const alt = ARCHIVE.find((a) => a.id === `biome_${act}b`)!;
  run.biomeVariant = run.archiveIds.includes(alt.id) && chance(mapRand, 50) ? 'B' : 'A';
  run.map = generateActMap(mapRand);
  run.ancientId = pick(streamFn(run.rng, 'event'), ANCIENTS.filter((a) => a.act === act)).id;
  if (run.archiveIds.includes('respec_wells')) run.passiveTree.freeRespecsRemaining = FREE_RESPECS_PER_ACT;
  run.phase = 'ancient_intro';
}

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

/**
 * The pure gameplay reducer. Illegal actions return the same state reference and no events.
 * `_meta` is part of the contract; unlocks a run depends on are frozen into RunState at creation so that a
 * save file alone reproduces the run.
 */
export function stepRun(state: RunState, action: GameAction, _meta: MetaProfile): StepResult {
  const events: VisualEvent[] = [];
  let delta: MetaDelta | null = null;
  let ok = false;
  const next = produce(state, (draft) => {
    const step: Step = { run: draft, events, delta: null };
    ok = applyAction(step, action);
    delta = step.delta;
  });
  if (!ok) return { state, events: [] };
  return { state: next, events, ...(delta ? { metaDelta: delta } : {}) };
}

/** In-place variant for headless simulation. Returns null when the action is illegal. */
export function stepRunInPlace(run: RunState, action: GameAction): { events: VisualEvent[]; metaDelta?: MetaDelta } | null {
  const step: Step = { run, events: [], delta: null };
  if (!applyAction(step, action)) return null;
  return { events: step.events, ...(step.delta ? { metaDelta: step.delta } : {}) };
}

const BUILD_PHASES: readonly RunState['phase'][] = ['map', 'campfire', 'reward', 'treasure', 'merchant', 'event', 'ancient_intro', 'endless_choice'];
/** Gems, Spirits and Passives can be changed any time outside combat. */
export const canEditBuild = (run: RunState): boolean => BUILD_PHASES.includes(run.phase);

function applyAction(s: Step, a: GameAction): boolean {
  const { run, events } = s;
  switch (a.type) {
    case 'PICK_ANCIENT_RELIC': return pickAncient(s, a.relicId);
    case 'MOVE_TO_NODE': return moveToNode(s, a.nodeId);
    case 'PLAY_CARD': return inCombat(s, () => playCard(run, events, a.instanceId, a.targetEnemyId));
    case 'USE_FLASK': {
      const use = flaskUse(run, a.slot);
      return use !== null && inCombat(s, () => useFlask(run, events, use, a.slot));
    }
    case 'DODGE_ROLL': return inCombat(s, () => dodgeRoll(run, events));
    case 'SWAP_WEAPON_SET': return inCombat(s, () => swapWeaponSet(run, events));
    case 'END_TURN': return inCombat(s, () => endTurn(run, events));
    case 'CLAIM_REWARD': return claimReward(run, a.kind, a.id);
    case 'FINISH_REWARD': return finishReward(s);
    case 'SOCKET_SUPPORT': return socketSupport(run, a.targetKind, a.targetId, a.supportId);
    case 'UNSOCKET_SUPPORT': return unsocketSupport(run, a.targetKind, a.targetId, a.socketIndex);
    case 'TOGGLE_SPIRIT_CARD': {
      if (whyCannotToggleSpirit(run, a.defId) !== null) return false;
      const spirit = run.spiritCards.find((x) => x.defId === a.defId)!;
      spirit.active = !spirit.active;
      syncDerived(run);
      return true;
    }
    case 'APPLY_CURRENCY': return applyCurrency(s, a.orb, a.targetKind, a.targetId);
    case 'ALLOCATE_PASSIVE': {
      if (!canEditBuild(run) || whyCannotAllocate(run.passiveTree, a.nodeId, a.mode) !== null) return false;
      allocate(run.passiveTree, a.nodeId, a.mode);
      syncDerived(run);
      return true;
    }
    case 'REFUND_PASSIVE': return refundPassive(run, a.nodeId);
    case 'CAMPFIRE_ACTION': return campfireAction(s, a.choice, a.questCardId);
    case 'EVENT_CHOICE': return eventChoice(s, a.optionIndex);
    case 'LEAVE_EVENT': {
      if (run.phase !== 'event' || !run.activeEvent?.resolved) return false;
      run.activeEvent = null;
      completeFloor(run);
      run.phase = 'map';
      return true;
    }
    case 'MERCHANT_BUY': return merchantBuy(run, a.itemIndex);
    case 'MERCHANT_REMOVE_CARD': return merchantRemove(run, a.cardInstanceId);
    case 'LEAVE_MERCHANT': {
      if (run.phase !== 'merchant') return false;
      run.merchantState = null;
      completeFloor(run);
      run.phase = 'map';
      return true;
    }
    case 'ENTER_ENDLESS_WAVE': {
      if (run.phase !== 'victory' && run.phase !== 'endless_choice') return false;
      run.endlessWave++;
      run.map = generateEndlessMap(run.endlessWave);
      run.hp = Math.min(run.maxHp, run.hp + Math.floor(run.maxHp * 0.25));
      run.phase = 'map';
      return true;
    }
    case 'CONCLUDE_RUN': {
      if (run.phase === 'game_over') return false;
      settle(s, {});
      run.combat = null;
      run.pendingReward = null;
      run.phase = 'game_over';
      return true;
    }
  }
}

/** Emits only the shards not yet paid out, so a victory followed by Endless never double-counts. */
function settle(s: Step, extra: Partial<MetaDelta>): void {
  const { run } = s;
  const total = runShards(run, run.victoryClaimed);
  const shards = Math.max(0, total - run.shardsAwarded);
  run.shardsAwarded = Math.max(run.shardsAwarded, total);
  const wave = run.endlessWave > 0 ? completedWaves(run) : 0;
  s.delta = { classId: run.classId, shards, ...(wave > 0 ? { endlessWave: wave } : {}), ...extra };
}
/** Waves fully cleared; the wave in progress does not count. */
export const completedWaves = (run: RunState): number => (run.phase === 'endless_choice' ? run.endlessWave : Math.max(0, run.endlessWave - 1));

/* ------------------------------------------------------------------ */
/* Map & floors                                                        */
/* ------------------------------------------------------------------ */

/** 1 Passive Point every 2 floors cleared. Returns the points gained. */
function completeFloor(run: RunState): number {
  run.stats.floorsCleared++;
  const gained = run.stats.floorsCleared % 2 === 0 ? 1 : 0;
  run.passiveTree.unspentPoints += gained;
  return gained;
}

function moveToNode(s: Step, nodeId: string): boolean {
  const { run } = s;
  if (run.phase !== 'map' || !reachableNodes(run.map).includes(nodeId)) return false;
  const node = run.map.nodes.find((n) => n.id === nodeId)!;
  run.map.currentNodeId = nodeId;
  run.map.visited.push(nodeId);
  run.floor++;
  switch (node.type) {
    case 'combat': enterCombat(s, 'normal', rollStandardEncounter(run, run.endlessWave > 0 ? 12 : node.row)); break;
    case 'elite': enterCombat(s, 'elite', rollEliteEncounter(run)); break;
    case 'boss': enterCombat(s, 'boss', rollBossEncounter(run)); break;
    case 'event': {
      const rand = streamFn(run.rng, 'event');
      const pool = EVENTS.filter((e) => e.act === run.act);
      const fresh = pool.filter((e) => !run.seenEventIds.includes(e.id));
      const ev = pick(rand, fresh.length > 0 ? fresh : pool);
      run.seenEventIds.push(ev.id);
      run.activeEvent = { eventId: ev.id, resolved: false, outcome: '', notes: [] };
      run.phase = 'event';
      break;
    }
    case 'campfire':
      run.campfire = { committed: 'none', respecsLeft: RESPECS_PER_CAMPFIRE };
      run.phase = 'campfire';
      break;
    case 'merchant':
      run.merchantState = { items: rollMerchant(run), removalUsed: false };
      run.phase = 'merchant';
      break;
    case 'treasure': {
      const rand = streamFn(run.rng, 'loot');
      const owned = new Set(run.relicIds);
      const relics = ANCIENTS.filter((x) => x.act === run.act).flatMap((x) => x.blessings).filter((r) => !owned.has(r.id));
      run.pendingReward = {
        source: 'treasure', gold: 0, cardChoices: [], supportChoices: [], currencies: [], equipment: rollUnique(run),
        relicChoices: relics.length > 0 ? [pick(rand, relics).id] : [], passivePointsGained: 0, questNotices: [],
      };
      run.phase = 'treasure';
      break;
    }
  }
  return true;
}

function pickAncient(s: Step, relicId: string): boolean {
  const { run } = s;
  if (run.phase !== 'ancient_intro') return false;
  const ancient = ANCIENTS.find((a) => a.id === run.ancientId);
  if (!ancient?.blessings.some((b) => b.id === relicId)) return false;
  gainRelic(s, relicId, []);
  run.phase = 'map';
  return true;
}

/* ------------------------------------------------------------------ */
/* Combat entry and exit                                               */
/* ------------------------------------------------------------------ */

function enterCombat(s: Step, kind: EncounterKind, enemies: EnemyState[]): void {
  const { run } = s;
  const rand = streamFn(run.rng, 'loot');
  const gold = kind === 'boss' ? randInt(rand, 80, 100) : kind === 'elite' ? randInt(rand, 30, 42) : randInt(rand, 13, 21);
  run.phase = 'combat';
  startCombat(run, enemies, kind, Math.round(gold * lootMult(run.waystone)), s.events);
  afterCombatStep(s);
}

function inCombat(s: Step, act: () => boolean): boolean {
  if (s.run.phase !== 'combat' || !s.run.combat) return false;
  if (!act()) return false;
  afterCombatStep(s);
  return true;
}

function afterCombatStep(s: Step): void {
  const { run } = s;
  const c = run.combat!;
  if (c.outcome === 'lost') {
    run.hp = 0;
    run.combat = null;
    settle(s, {});
    run.phase = 'game_over';
  } else if (c.outcome === 'won') {
    winCombat(s);
  }
}

function winCombat(s: Step): void {
  const { run } = s;
  const c = run.combat!;
  const kind = c.kind;
  const gold = c.goldPool;
  run.combat = null;
  // Weapon Set I is the resting stance outside combat.
  const stats = deriveStats(run, 1);
  run.maxHp = stats.maxHp;
  run.hp = Math.min(run.hp, run.maxHp);

  const questNotices = resolveQuests(s);
  let points = completeFloor(run);
  if (kind === 'boss' && run.endlessWave === 0) {
    run.passiveTree.unspentPoints += 2;
    points += 2;
  }
  if (kind === 'boss' && run.act === 3 && run.endlessWave === 0) {
    run.victoryClaimed = true;
    run.phase = 'victory';
    settle(s, { victory: true, tierCleared: run.waystone.tier });
    return;
  }
  const rand = streamFn(run.rng, 'loot');
  const source = kind === 'normal' ? 'combat' : kind;
  const currencies: CurrencyId[] = [];
  const orbs = kind === 'boss' ? 2 : kind === 'elite' ? 1 : chance(rand, 35 * lootMult(run.waystone)) ? 1 : 0;
  for (let i = 0; i < orbs; i++) currencies.push(rollCurrency(run));
  const spiritUnlocked = kind === 'boss' && run.endlessWave === 0 ? unlockNextSpirit(run) : undefined;
  run.pendingReward = {
    source, gold, cardChoices: rollCards(run, 3, source), supportChoices: rollSupports(run, 2), currencies,
    equipment: kind !== 'normal' || chance(rand, 20) ? rollEquipment(run, source) : null,
    relicChoices: [], passivePointsGained: points, questNotices, ...(spiritUnlocked ? { spiritUnlocked } : {}),
  };
  run.phase = 'reward';
}

function unlockNextSpirit(run: RunState): string | undefined {
  const next = SPIRITS.find((x) => x.classId === run.classId && !run.spiritCards.some((k) => k.defId === x.id));
  if (!next) return undefined;
  run.spiritCards.push({ defId: next.id, active: false, socketedSupportIds: [] });
  return next.id;
}

/** Transforms completed Quest Cards into their Unique card or relic. */
function resolveQuests(s: Step): string[] {
  const { run } = s;
  const notices: string[] = [];
  for (const card of [...run.deck]) {
    const def = Cards.get(card.defId);
    if (!def.quest || (card.questProgress ?? 0) < def.quest.required) continue;
    const i = run.deck.findIndex((k) => k.instanceId === card.instanceId);
    if (def.quest.rewardKind === 'card') {
      const reward = createCard(run, def.quest.rewardId);
      run.deck[i] = reward;
      notices.push(`${def.name} became ${Cards.get(reward.defId).name}`);
    } else {
      run.deck.splice(i, 1);
      gainRelic(s, def.quest.rewardId, []);
      notices.push(`${def.name} became the relic ${Relics.get(def.quest.rewardId).name}`);
    }
  }
  return notices;
}

/* ------------------------------------------------------------------ */
/* Rewards                                                             */
/* ------------------------------------------------------------------ */

export function equipItem(run: RunState, item: EquipmentItem): void {
  if (run.equipment[item.slot]) run.gold += SALVAGE_GOLD;
  run.equipment[item.slot] = item;
  syncDerived(run);
}
/** Gold for the piece an upgrade replaces. */
export const SALVAGE_GOLD = 12;

function claimReward(run: RunState, kind: 'gold' | 'card' | 'support' | 'currency' | 'equipment' | 'relic' | 'skip', id?: string): boolean {
  const r = run.pendingReward;
  if (!r || (run.phase !== 'reward' && run.phase !== 'treasure')) return false;
  switch (kind) {
    case 'gold':
      if (r.gold <= 0) return false;
      run.gold += r.gold;
      r.gold = 0;
      return true;
    case 'card': {
      const card = r.cardChoices.find((c) => c.instanceId === id);
      if (!card) return false;
      run.deck.push(card);
      r.cardChoices = [];
      r.supportChoices = []; // one pick: a card OR a support
      return true;
    }
    case 'support':
      if (!id || !r.supportChoices.includes(id)) return false;
      run.supportInventory.push(id);
      r.cardChoices = [];
      r.supportChoices = [];
      return true;
    case 'currency': {
      const i = id ? r.currencies.indexOf(id as CurrencyId) : 0;
      if (i < 0 || !r.currencies[i]) return false;
      run.currencies[r.currencies[i]]++;
      r.currencies.splice(i, 1);
      return true;
    }
    case 'equipment':
      if (!r.equipment) return false;
      equipItem(run, r.equipment);
      r.equipment = null;
      r.relicChoices = [];
      return true;
    case 'relic':
      if (!id || !r.relicChoices.includes(id)) return false;
      gainRelic({ run, events: [], delta: null }, id, []);
      r.relicChoices = [];
      r.equipment = null;
      return true;
    case 'skip':
      if (r.cardChoices.length === 0 && r.supportChoices.length === 0) return false;
      r.cardChoices = [];
      r.supportChoices = [];
      return true;
  }
}

function finishReward(s: Step): boolean {
  const { run } = s;
  const r = run.pendingReward;
  if (!r || (run.phase !== 'reward' && run.phase !== 'treasure')) return false;
  // Gold and orbs have no downside, so leaving never forfeits them.
  run.gold += r.gold;
  for (const orb of r.currencies) run.currencies[orb]++;
  run.pendingReward = null;
  if (r.source === 'treasure') completeFloor(run);
  if (r.source !== 'boss') {
    run.phase = 'map';
    return true;
  }
  if (run.endlessWave > 0) {
    run.phase = 'endless_choice';
    settle(s, {});
    return true;
  }
  run.hp = Math.min(run.maxHp, run.hp + Math.floor((run.maxHp * ACT_HEAL_PCT) / 100));
  gainFlaskCharges(run, 999);
  beginAct(run, (run.act + 1) as 2 | 3);
  return true;
}

function gainRelic(s: Step, relicId: string, notes: string[]): void {
  const relic = Relics.get(relicId);
  if (!s.run.relicIds.includes(relicId)) s.run.relicIds.push(relicId);
  syncDerived(s.run);
  if (relic.onPickup) applyPickups(s, relic.onPickup, notes);
}

/* ------------------------------------------------------------------ */
/* Pickups (events, blessings)                                         */
/* ------------------------------------------------------------------ */

function applyPickups(s: Step, effects: readonly PickupEffect[], notes: string[]): void {
  const { run } = s;
  const rand = streamFn(run.rng, 'event');
  const hpShift = (n: number): void => {
    const before = run.hp;
    run.hp = Math.max(1, Math.min(run.maxHp, run.hp + n));
    if (run.hp !== before) notes.push(`${run.hp > before ? '+' : ''}${run.hp - before} HP`);
  };
  const addCard = (card: CardInstance): void => {
    run.deck.push(card);
    notes.push(`Gained ${Cards.get(card.defId).name}`);
  };
  for (const e of effects) {
    switch (e.kind) {
      case 'gold': {
        const before = run.gold;
        run.gold = Math.max(0, run.gold + e.amount);
        notes.push(`${run.gold >= before ? '+' : ''}${run.gold - before} Gold`);
        break;
      }
      case 'hp': hpShift(e.amount); break;
      case 'hp_pct': hpShift(Math.trunc(((e.amount < 0 ? run.hp : run.maxHp) * e.amount) / 100)); break;
      case 'max_hp':
        run.baseMaxHp = Math.max(10, run.baseMaxHp + e.amount);
        syncDerived(run);
        notes.push(`${e.amount > 0 ? '+' : ''}${e.amount} Max HP`);
        break;
      case 'card': case 'quest': addCard(createCard(run, e.cardId)); break;
      case 'random_card': addCard(randomCardOfTier(run, e.tier)); break;
      case 'remove_card': {
        const pool = run.deck.filter((c) => (e.pool === 'curse' ? Cards.get(c.defId).tier === 'Curse' : !!Cards.get(c.defId).starter));
        if (pool.length === 0) break;
        removeCard(run, pick(rand, pool).instanceId, notes);
        break;
      }
      case 'support': {
        const id = rollSupports(run, 1)[0];
        run.supportInventory.push(id);
        notes.push('Gained a Support Gem');
        break;
      }
      case 'currency':
        run.currencies[e.orb] += e.amount;
        notes.push(`+${e.amount} Currency`);
        break;
      case 'random_currency':
        for (let i = 0; i < e.amount; i++) run.currencies[rollCurrency(run)]++;
        notes.push(`+${e.amount} Currency`);
        break;
      case 'equipment': {
        const item = e.unique ? rollUnique(run) : rollEquipment(run, 'elite');
        equipItem(run, item);
        notes.push(`Equipped ${item.name}`);
        break;
      }
      case 'passive_points':
        run.passiveTree.unspentPoints += e.amount;
        notes.push(`+${e.amount} Passive Points`);
        break;
      case 'flask_charges': gainFlaskCharges(run, e.amount); notes.push(`${e.amount} Flask Charges`); break;
      case 'socket_random': {
        const pool = run.deck.filter((c) => isCraftable(c) && !c.corrupted && c.maxSockets < 3);
        for (const c of sample(rand, pool, e.amount)) {
          const live = run.deck.find((k) => k.instanceId === c.instanceId)!;
          live.maxSockets++;
          notes.push(`${Cards.get(c.defId).name} gained a Socket`);
        }
        break;
      }
      case 'transform_starters': {
        const pool = shuffle(rand, run.deck.filter((c) => !!Cards.get(c.defId).starter).map((c) => c.instanceId));
        for (const id of pool.slice(0, e.amount)) {
          const old = Cards.get(run.deck.find((c) => c.instanceId === id)!.defId).name;
          returnSupports(run, id);
          const next = randomCardOfTier(run, 'Common');
          run.deck[run.deck.findIndex((c) => c.instanceId === id)] = next;
          notes.push(`${old} became ${Cards.get(next.defId).name}`);
        }
        break;
      }
      case 'relic': gainRelic(s, e.relicId, notes); break;
      case 'elite_fight':
        run.activeEvent = null;
        enterCombat(s, 'elite', rollEliteEncounter(run));
        break;
    }
  }
}

function returnSupports(run: RunState, instanceId: string): void {
  const card = run.deck.find((c) => c.instanceId === instanceId);
  if (card) run.supportInventory.push(...card.socketedSupportIds.splice(0));
}
/** Removing a card gives back its Support Gems. */
function removeCard(run: RunState, instanceId: string, notes: string[]): void {
  const i = run.deck.findIndex((c) => c.instanceId === instanceId);
  if (i < 0) return;
  notes.push(`Removed ${Cards.get(run.deck[i].defId).name}`);
  returnSupports(run, instanceId);
  run.deck.splice(i, 1);
}

/** Null when the option can be chosen. */
export function eventOptionBlocked(run: RunState, option: EventOptionDef): string | null {
  if (option.requires?.gold && run.gold < option.requires.gold) return `Needs ${option.requires.gold} Gold`;
  if (option.requires?.hp && run.hp < option.requires.hp) return `Needs ${option.requires.hp} HP`;
  const curseOnly = option.effects.some((e) => e.kind === 'remove_card' && e.pool === 'curse') && !option.effects.some((e) => e.kind === 'remove_card' && e.pool === 'starter');
  if (curseOnly && !run.deck.some((c) => Cards.get(c.defId).tier === 'Curse')) return 'You carry no Curse';
  return null;
}

function eventChoice(s: Step, index: number): boolean {
  const { run } = s;
  const ev = run.activeEvent;
  if (run.phase !== 'event' || !ev || ev.resolved) return false;
  const def = Events.get(ev.eventId);
  const option = def.options[index];
  if (!option) return false;
  // If every option is blocked the player must never be stuck: any choice then leaves with nothing.
  if (eventOptionBlocked(run, option)) {
    if (!def.options.every((o) => eventOptionBlocked(run, o))) return false;
    ev.resolved = true;
    ev.outcome = 'You have nothing to offer, and walk on.';
    return true;
  }
  const notes: string[] = [];
  const won = !option.gamble || chance(streamFn(run.rng, 'event'), option.gamble.pct);
  ev.resolved = true;
  ev.outcome = option.outcome;
  applyPickups(s, won ? option.effects : option.gamble!.elseEffects, notes);
  if (run.activeEvent) run.activeEvent.notes = notes;
  return true;
}

/* ------------------------------------------------------------------ */
/* Gem Bench, Spirit and crafting                                      */
/* ------------------------------------------------------------------ */

export function whyCannotSocket(run: RunState, targetKind: 'card' | 'spirit', targetId: string, supportId: string): string | null {
  if (!canEditBuild(run)) return 'Only outside combat';
  if (!run.supportInventory.includes(supportId)) return 'Gem not in inventory';
  if (targetKind === 'card') {
    const card = run.deck.find((c) => c.instanceId === targetId);
    if (!card || !isCraftable(card)) return 'Cannot hold Support Gems';
    return supportIllegalReason(cardTags(card), card.socketedSupportIds, card.maxSockets, supportId);
  }
  const spirit = run.spiritCards.find((x) => x.defId === targetId);
  if (!spirit) return 'Unknown Spirit Skill';
  const illegal = supportIllegalReason(Spirits.get(targetId).tags, spirit.socketedSupportIds, SPIRIT_SOCKETS, supportId);
  if (illegal) return illegal;
  if (spirit.active) {
    const mods = globalModifiers(run, 1);
    const extra = spiritCost(run, { ...spirit, socketedSupportIds: [...spirit.socketedSupportIds, supportId] }, mods) - spiritCost(run, spirit, mods);
    if (reservedSpirit(run) + extra > run.maxSpirit) return 'Not enough Spirit';
  }
  return null;
}

function socketSupport(run: RunState, kind: 'card' | 'spirit', id: string, supportId: string): boolean {
  if (whyCannotSocket(run, kind, id, supportId) !== null) return false;
  run.supportInventory.splice(run.supportInventory.indexOf(supportId), 1);
  const host = kind === 'card' ? run.deck.find((c) => c.instanceId === id)! : run.spiritCards.find((x) => x.defId === id)!;
  host.socketedSupportIds.push(supportId);
  return true;
}

function unsocketSupport(run: RunState, kind: 'card' | 'spirit', id: string, index: number): boolean {
  if (!canEditBuild(run)) return false;
  const host = kind === 'card' ? run.deck.find((c) => c.instanceId === id) : run.spiritCards.find((x) => x.defId === id);
  if (!host || host.socketedSupportIds[index] === undefined) return false;
  run.supportInventory.push(...host.socketedSupportIds.splice(index, 1));
  return true;
}

export function whyCannotToggleSpirit(run: RunState, defId: string): string | null {
  if (run.phase === 'combat' || !canEditBuild(run)) return 'Only outside combat';
  const spirit = run.spiritCards.find((x) => x.defId === defId);
  if (!spirit) return 'Not unlocked yet';
  if (spirit.active) return null;
  const needed = spiritCost(run, spirit);
  const free = run.maxSpirit - reservedSpirit(run);
  return needed > free ? `Needs ${needed} Spirit (${free} free)` : null;
}

/** Orbs are used at Campfires through the Craft & Socket choice. */
export function whyCannotUseOrbs(run: RunState): string | null {
  if (run.phase !== 'campfire' || !run.campfire) return 'Orbs can only be used at a Campfire';
  return run.campfire.committed === 'done' ? 'This Campfire is spent' : null;
}

export function craftTarget(run: RunState, kind: 'card' | 'equipment', id: string): CraftTarget | null {
  if (kind === 'card') {
    const card = run.deck.find((c) => c.instanceId === id);
    return card ? { kind: 'card', card } : null;
  }
  const item = Object.values(run.equipment).find((e) => e?.instanceId === id);
  return item ? { kind: 'equipment', item } : null;
}

function applyCurrency(s: Step, orb: CurrencyId, kind: 'card' | 'equipment', id: string): boolean {
  const { run } = s;
  if (whyCannotUseOrbs(run) !== null || run.currencies[orb] <= 0) return false;
  const target = craftTarget(run, kind, id);
  if (!target || whyCannotCraft(orb, target) !== null) return false;
  run.currencies[orb]--;
  run.campfire!.committed = 'craft';
  const result = applyOrb(streamFn(run.rng, 'loot'), orb, target);
  s.events.push(result.corruption ? { type: 'CORRUPTION_RESULT', outcome: result.corruption } : { type: 'CRAFTED', orb });
  syncDerived(run);
  return true;
}

/** Respecs come from the current Campfire first, then from Respec Wells. */
export function whyCannotRespec(run: RunState, nodeId?: string): string | null {
  if (!canEditBuild(run)) return 'Only outside combat';
  const atFire = run.phase === 'campfire' && run.campfire && run.campfire.committed !== 'done' && run.campfire.respecsLeft > 0;
  if (!atFire && run.passiveTree.freeRespecsRemaining <= 0) return 'Refund at a Campfire';
  return nodeId ? whyCannotRefund(run.passiveTree, nodeId) : null;
}
function refundPassive(run: RunState, nodeId: string): boolean {
  if (whyCannotRespec(run, nodeId) !== null) return false;
  if (run.passiveTree.freeRespecsRemaining > 0) run.passiveTree.freeRespecsRemaining--;
  else {
    run.campfire!.respecsLeft--;
    run.campfire!.committed = 'craft';
  }
  refund(run.passiveTree, nodeId);
  syncDerived(run);
  return true;
}

export const restHealPct = (run: RunState): number => Math.max(0, REST_HEAL_PCT - waystoneValue(run, 'lessRest') + flatStat(globalModifiers(run, 1), 'restHeal'));

function campfireAction(s: Step, choice: 'rest' | 'craft_done' | 'advance_quest', questCardId?: string): boolean {
  const { run } = s;
  const fire = run.campfire;
  if (run.phase !== 'campfire' || !fire) return false;
  if (choice !== 'craft_done' && fire.committed !== 'none') return false;
  if (choice === 'rest') {
    run.hp = Math.min(run.maxHp, run.hp + Math.floor((run.maxHp * restHealPct(run)) / 100));
    gainFlaskCharges(run, 999);
  } else if (choice === 'advance_quest') {
    const card = run.deck.find((c) => c.instanceId === questCardId && isQuest(c));
    if (!card) return false;
    const quest = Cards.get(card.defId).quest!;
    card.questProgress = Math.min(quest.required, (card.questProgress ?? 0) + 1);
    if (card.questProgress >= quest.required) {
      s.events.push({ type: 'QUEST_COMPLETE', name: Cards.get(card.defId).name });
      resolveQuests(s);
    }
  }
  run.campfire = null;
  completeFloor(run);
  run.phase = 'map';
  return true;
}

/* ------------------------------------------------------------------ */
/* Flasks                                                              */
/* ------------------------------------------------------------------ */

/** Effects and cost of a flask after its affixes and Flask Effect modifiers. */
export function flaskUse(run: RunState, slot: 'life_flask' | 'utility_flask'): FlaskUse | null {
  const item = run.equipment[slot];
  const flask = item && Items.get(item.defId).flask;
  if (!item || !flask) return null;
  const affix = (stat: string): number => item.affixes.filter((a) => Affixes.get(a.id).stat === stat).reduce((sum, a) => sum + a.value, 0);
  const mult = increasedMult(statTotals(globalModifiers(run, run.combat?.activeWeaponSet ?? 1), 'flaskEffect').increased + affix('flaskSelfEffect'));
  const effects = flask.effects.map((e) => {
    if (e.kind === 'heal' || e.kind === 'guard' || e.kind === 'buildup' || e.kind === 'dot') return { ...e, amount: Math.floor(e.amount * mult) };
    if (e.kind === 'status' && e.status !== 'vulnerable') return { ...e, value: Math.floor(e.value * mult) };
    return e;
  });
  const guard = affix('flaskGuard');
  return { effects: guard > 0 ? [...effects, { kind: 'guard', amount: guard }] : effects, cost: item.chargesPerUse ?? flask.perUse };
}

/* ------------------------------------------------------------------ */
/* Merchant                                                            */
/* ------------------------------------------------------------------ */

const CARD_PRICE = { Common: 45, Uncommon: 70, Rare: 120, Neutral: 50 } as const;
const ORB_PRICE: Record<CurrencyId, number> = { transmute: 28, augment: 32, regal: 58, chaos: 62, jeweller: 72, vaal: 80 };
const taxed = (run: RunState, price: number): number => Math.round(price * (1 + waystoneValue(run, 'merchantTax') / 100));
export const removalCost = (run: RunState): number => taxed(run, 75 + 25 * run.cardRemovals);

function rollMerchant(run: RunState): MerchantItem[] {
  const rand = streamFn(run.rng, 'loot');
  const price = (base: number): { price: number; sold: false } => ({ price: taxed(run, Math.round(base * (0.9 + rand() * 0.2))), sold: false });
  const items: MerchantItem[] = [];
  for (const card of rollCards(run, 4, 'merchant')) {
    const tier = Cards.get(card.defId).tier as keyof typeof CARD_PRICE;
    items.push({ kind: 'card', card, ...price(CARD_PRICE[tier] + (card.rarity === 'Magic' ? 15 : 0)) });
  }
  for (const supportId of rollSupports(run, 2)) items.push({ kind: 'support', supportId, ...price(80) });
  for (let i = 0; i < 2; i++) {
    const item = rollEquipment(run, 'merchant');
    items.push({ kind: 'equipment', item, ...price(item.rarity === 'Unique' ? 170 : item.rarity === 'Rare' ? 115 : item.rarity === 'Magic' ? 80 : 50) });
  }
  for (const orb of sample(rand, CURRENCY_IDS, 3)) items.push({ kind: 'currency', orb, ...price(ORB_PRICE[orb]) });
  return items;
}

function merchantBuy(run: RunState, index: number): boolean {
  const item = run.merchantState?.items[index];
  if (run.phase !== 'merchant' || !item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price;
  item.sold = true;
  switch (item.kind) {
    case 'card': run.deck.push(item.card); break;
    case 'support': run.supportInventory.push(item.supportId); break;
    case 'equipment': equipItem(run, item.item); break;
    case 'currency': run.currencies[item.orb]++; break;
  }
  return true;
}

function merchantRemove(run: RunState, cardId: string): boolean {
  const m = run.merchantState;
  const cost = removalCost(run);
  if (run.phase !== 'merchant' || !m || m.removalUsed || run.gold < cost || run.deck.length <= 5) return false;
  const card = run.deck.find((c) => c.instanceId === cardId);
  if (!card || isQuest(card)) return false;
  run.gold -= cost;
  run.cardRemovals++;
  m.removalUsed = true;
  removeCard(run, cardId, []);
  return true;
}
