import { Cards, Enemies, Events, Passives } from '../../content';
import { isQuest, whyUnplayable } from '../cards';
import { startCombat, toCombatCard, whyCannotDodge } from '../combat';
import { CURRENCY_IDS, whyCannotCraft } from '../crafting';
import { spawnEnemy } from '../encounters';
import { createCard } from '../loot';
import { reachableNodes } from '../mapGen';
import { createMeta } from '../meta';
import { whyCannotAllocate } from '../passiveTree';
import { createRun, eventOptionBlocked, flaskUse, removalCost, whyCannotRespec, whyCannotSocket, whyCannotToggleSpirit } from '../run';
import type { AscendancyId, ClassId, CombatCard, EnemyState, GameAction, MetaProfile, RunState, WaystoneConfig } from '../types';

export const META: MetaProfile = createMeta();
export const VETERAN: MetaProfile = { ...createMeta(), highestTierCleared: 15, classAscendancyPoints: { titan: 8, necromancer: 8, mercenary: 8 } };
export const waystone = (tier = 0, modifierIds: string[] = []): WaystoneConfig => ({ tier, modifierIds, corrupted: false, bonusRewardMult: 1 });

export interface RunOptions { seed?: string; tier?: number; mods?: string[]; ascendancy?: AscendancyId; nodes?: string[]; meta?: MetaProfile }
export function newRun(classId: ClassId = 'titan', o: RunOptions = {}): RunState {
  const meta = o.meta ?? (o.ascendancy ? VETERAN : META);
  return createRun({ seed: o.seed ?? 'test', classId, ascendancyId: o.ascendancy ?? null, ascendancyNodes: o.nodes ?? [], waystone: waystone(o.tier ?? (o.ascendancy ? 1 : 0), o.mods) }, meta);
}

/** A plain target dummy: no armor, no resistances, never evades. */
export function dummy(run: RunState, over: Partial<EnemyState> = {}): EnemyState {
  const e = spawnEnemy(run, Enemies.get('e_mire_leech'));
  return { ...e, hp: 100, maxHp: 100, armor: 0, energyShield: 0, maxEnergyShield: 0, resistances: { Physical: 0, Fire: 0, Cold: 0, Lightning: 0, Chaos: 0 }, ailmentThreshold: 1000, damageMult: 1, intentId: 'gnaw', ...over };
}

/** Drops the run straight into a fight with no spirits, an empty hand and 10 Energy. */
export function fight(run: RunState, enemies: EnemyState[], cards: string[] = []): CombatCard[] {
  for (const s of run.spiritCards) s.active = false;
  startFight(run, enemies);
  const c = run.combat!;
  c.player.energy = 10;
  c.hand = [];
  return cards.map((id) => give(run, id));
}
export function startFight(run: RunState, enemies: EnemyState[]): void {
  run.phase = 'combat';
  startCombat(run, enemies, 'normal', 10, []);
}
export function give(run: RunState, defId: string, supports: string[] = []): CombatCard {
  const card = toCombatCard(createCard(run, defId, { maxSockets: 4 }));
  card.socketedSupportIds = supports;
  run.combat!.hand.push(card);
  return card;
}
export const foe = (run: RunState, i = 0): EnemyState => run.combat!.enemies[i];

/** Every legal action in the current state, used by the fuzzer. */
export function legalActions(run: RunState): GameAction[] {
  const out: GameAction[] = [];
  const c = run.combat;
  if (run.phase === 'combat' && c) {
    for (const k of c.hand) {
      if (whyUnplayable(run, k)) continue;
      if (Cards.get(k.defId).targeting === 'enemy') for (const e of c.enemies) out.push({ type: 'PLAY_CARD', instanceId: k.instanceId, targetEnemyId: e.id });
      else out.push({ type: 'PLAY_CARD', instanceId: k.instanceId });
    }
    out.push({ type: 'END_TURN' });
    if (!whyCannotDodge(run)) out.push({ type: 'DODGE_ROLL' });
    if (!c.swapUsedThisTurn) out.push({ type: 'SWAP_WEAPON_SET' });
    for (const slot of ['life_flask', 'utility_flask'] as const) {
      const use = flaskUse(run, slot);
      if (use && (run.equipment[slot]?.charges ?? 0) >= use.cost) out.push({ type: 'USE_FLASK', slot });
    }
    return out;
  }
  // Free build edits, available in every non-combat phase
  if (!['victory', 'game_over'].includes(run.phase)) {
    for (const n of Passives.all) for (const mode of ['shared', 'set1', 'set2'] as const) if (!whyCannotAllocate(run.passiveTree, n.id, mode)) out.push({ type: 'ALLOCATE_PASSIVE', nodeId: n.id, mode });
    for (const id of [...run.passiveTree.allocatedShared, ...run.passiveTree.allocatedSet1, ...run.passiveTree.allocatedSet2]) if (!whyCannotRespec(run, id)) out.push({ type: 'REFUND_PASSIVE', nodeId: id });
    for (const supportId of new Set(run.supportInventory)) {
      for (const card of run.deck) if (!whyCannotSocket(run, 'card', card.instanceId, supportId)) out.push({ type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: card.instanceId, supportId });
      for (const s of run.spiritCards) if (!whyCannotSocket(run, 'spirit', s.defId, supportId)) out.push({ type: 'SOCKET_SUPPORT', targetKind: 'spirit', targetId: s.defId, supportId });
    }
    for (const s of run.spiritCards) if (!whyCannotToggleSpirit(run, s.defId)) out.push({ type: 'TOGGLE_SPIRIT_CARD', defId: s.defId });
  }
  switch (run.phase) {
    case 'ancient_intro': break;
    case 'map': for (const nodeId of reachableNodes(run.map)) out.push({ type: 'MOVE_TO_NODE', nodeId }); break;
    case 'reward': case 'treasure': {
      const r = run.pendingReward!;
      for (const k of r.cardChoices) out.push({ type: 'CLAIM_REWARD', kind: 'card', id: k.instanceId });
      for (const id of r.supportChoices) out.push({ type: 'CLAIM_REWARD', kind: 'support', id });
      for (const id of r.relicChoices) out.push({ type: 'CLAIM_REWARD', kind: 'relic', id });
      if (r.equipment) out.push({ type: 'CLAIM_REWARD', kind: 'equipment' });
      out.push({ type: 'FINISH_REWARD' });
      break;
    }
    case 'event': {
      const ev = run.activeEvent!;
      if (ev.resolved) out.push({ type: 'LEAVE_EVENT' });
      else Events.get(ev.eventId).options.forEach((o, i) => { if (!eventOptionBlocked(run, o)) out.push({ type: 'EVENT_CHOICE', optionIndex: i }); });
      if (!ev.resolved && Events.get(ev.eventId).options.every((o) => eventOptionBlocked(run, o))) out.push({ type: 'EVENT_CHOICE', optionIndex: 0 });
      break;
    }
    case 'campfire': {
      out.push({ type: 'CAMPFIRE_ACTION', choice: 'craft_done' });
      if (run.campfire!.committed === 'none') {
        out.push({ type: 'CAMPFIRE_ACTION', choice: 'rest' });
        for (const q of run.deck.filter(isQuest)) out.push({ type: 'CAMPFIRE_ACTION', choice: 'advance_quest', questCardId: q.instanceId });
      }
      for (const orb of CURRENCY_IDS) {
        if (run.currencies[orb] <= 0) continue;
        for (const card of run.deck) if (!whyCannotCraft(orb, { kind: 'card', card })) out.push({ type: 'APPLY_CURRENCY', orb, targetKind: 'card', targetId: card.instanceId });
        for (const item of Object.values(run.equipment)) if (item && !whyCannotCraft(orb, { kind: 'equipment', item })) out.push({ type: 'APPLY_CURRENCY', orb, targetKind: 'equipment', targetId: item.instanceId });
      }
      break;
    }
    case 'merchant':
      out.push({ type: 'LEAVE_MERCHANT' });
      run.merchantState!.items.forEach((m, i) => { if (!m.sold && run.gold >= m.price) out.push({ type: 'MERCHANT_BUY', itemIndex: i }); });
      if (!run.merchantState!.removalUsed && run.gold >= removalCost(run) && run.deck.length > 5) for (const k of run.deck.filter((x) => !isQuest(x)).slice(0, 3)) out.push({ type: 'MERCHANT_REMOVE_CARD', cardInstanceId: k.instanceId });
      break;
    case 'victory': case 'endless_choice': out.push({ type: 'ENTER_ENDLESS_WAVE' }, { type: 'CONCLUDE_RUN' }); break;
  }
  return out;
}
