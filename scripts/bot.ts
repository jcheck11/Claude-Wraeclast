import { Cards, Events, Items, Passives, Supports } from '../src/content';
import { cardTags, dealsDamage, isQuest, supportIllegalReason, whyUnplayable } from '../src/engine/cards';
import { currentMove, dodgeCost, whyCannotDodge } from '../src/engine/combat';
import { CURRENCY_IDS, whyCannotCraft } from '../src/engine/crafting';
import { previewCardResolution, previewEnemyIntent } from '../src/engine/damage';
import { reachableNodes } from '../src/engine/mapGen';
import { globalTriggers } from '../src/engine/modifiers';
import { pathTo, whyCannotAllocate, weaponPoints } from '../src/engine/passiveTree';
import { eventOptionBlocked, flaskUse, removalCost, whyCannotSocket, whyCannotToggleSpirit } from '../src/engine/run';
import { spiritCost } from '../src/engine/stats';
import type { CardInstance, ClassId, CombatCard, EnemyState, EquipmentItem, GameAction, MapNode, NodeType, PickupEffect, RunState } from '../src/engine/types';

/** A deliberately simple, deterministic player: greedy one-card lookahead on the engine's own previews. */

const PASSIVE_PLAN: Record<ClassId, string[]> = {
  titan: ['mid_slam_n0', 'mid_slam_n1', 'mid_bleed_n1', 'outer_is_4', 'outer_is_9', 'mid_bleed_n0', 'outer_sd_6', 'outer_sd_1'],
  necromancer: ['mid_doom_n0', 'mid_doom_n1', 'mid_minion_n0', 'outer_is_1', 'outer_di_9', 'mid_minion_n1', 'outer_is_4', 'outer_di_6'],
  mercenary: ['mid_shock_n1', 'mid_shock_n0', 'mid_cold_n0', 'outer_di_1', 'outer_sd_9', 'outer_sd_4', 'mid_cold_n1', 'outer_di_4'],
};
const SPIRIT_PRIORITY: Record<ClassId, string[]> = {
  titan: ['s_scavenged_plating', 's_overwhelming_presence', 's_time_of_need', 's_herald_of_ash'],
  necromancer: ['s_raise_skeletal_guard', 's_blasphemy_enfeeble', 's_withering_presence', 's_grim_feast'],
  mercenary: ['s_wind_dancer', 's_ballista_totem', 's_herald_of_thunder', 's_combat_frenzy'],
};
const RELIC_RANK = ['r_corroded_heart', 'r_sun_ledger', 'r_piston_heart', 'r_vaal_contract', 'r_burning_tongue', 'r_tidal_crown', 'r_mossbound_idol', 'r_riveted_skin', 'r_mortar_of_souls', 'r_gilded_chalice', 'r_phoenix_ash', 'r_keystone_shard', 'r_weeping_rune', 'r_barnacled_sigil', 'r_plumb_line', 'r_ember_covenant', 'r_spare_parts', 'r_salted_purse'];
const relicScore = (id: string): number => RELIC_RANK.length - (RELIC_RANK.indexOf(id) + 1 || RELIC_RANK.length);

export function chooseAction(run: RunState): GameAction | null {
  switch (run.phase) {
    case 'ancient_intro': return ancient(run);
    case 'combat': return combat(run);
    case 'reward': case 'treasure': return reward(run) ?? build(run) ?? { type: 'FINISH_REWARD' };
    case 'event': return event(run);
    case 'campfire': return campfire(run);
    case 'merchant': return merchant(run) ?? { type: 'LEAVE_MERCHANT' };
    case 'map': return build(run) ?? path(run);
    case 'victory': case 'endless_choice': return { type: 'CONCLUDE_RUN' };
    case 'game_over': return null;
  }
}

function ancient(run: RunState): GameAction {
  const id = run.ancientId!;
  const blessings: Record<string, string[]> = {
    a_ogham_mother: ['r_corroded_heart', 'r_mossbound_idol', 'r_weeping_rune'], a_drowned_king: ['r_tidal_crown', 'r_barnacled_sigil', 'r_salted_purse'],
    a_cinder_prophet: ['r_burning_tongue', 'r_phoenix_ash', 'r_ember_covenant'], a_iron_midwife: ['r_piston_heart', 'r_riveted_skin', 'r_spare_parts'],
    a_blood_vizier: ['r_sun_ledger', 'r_vaal_contract', 'r_gilded_chalice'], a_last_mason: ['r_mortar_of_souls', 'r_keystone_shard', 'r_plumb_line'],
  };
  return { type: 'PICK_ANCIENT_RELIC', relicId: blessings[id].find((r) => !run.relicIds.includes(r)) ?? blessings[id][0] };
}

/* ---------------- combat ---------------- */

interface Threat { enemy: EnemyState; damage: number }
function threats(run: RunState): Threat[] {
  return run.combat!.enemies.map((enemy) => ({
    enemy, damage: enemy.locks.stun || enemy.locks.freeze || enemy.locks.electrocute ? 0 : previewEnemyIntent(run, enemy, currentMove(enemy))?.total ?? 0,
  }));
}

function combat(run: RunState): GameAction {
  const c = run.combat!;
  const list = threats(run);
  const incoming = list.reduce((s, t) => s + t.damage, 0);
  const exposed = Math.max(0, incoming - c.player.guard);
  const lethal = exposed >= run.hp + c.player.energyShield;

  const life = flaskUse(run, 'life_flask');
  if (life && (run.equipment.life_flask?.charges ?? 0) >= life.cost && (run.hp < run.maxHp * 0.45 || (lethal && run.hp < run.maxHp * 0.8))) return { type: 'USE_FLASK', slot: 'life_flask' };
  const util = flaskUse(run, 'utility_flask');
  if (util && (run.equipment.utility_flask?.charges ?? 0) >= util.cost && (c.kind !== 'normal' ? incoming > 0 : exposed > 10)) return { type: 'USE_FLASK', slot: 'utility_flask' };

  let best: { action: GameAction; score: number } | null = null;
  for (const card of c.hand) {
    if (whyUnplayable(run, card)) continue;
    const def = Cards.get(card.defId);
    const targets = def.targeting === 'enemy' ? c.enemies.map((e) => e.id) : [undefined];
    for (const t of targets) {
      const score = scorePlay(run, card, t, list, exposed);
      if (score > 0.4 && (!best || score > best.score)) best = { action: { type: 'PLAY_CARD', instanceId: card.instanceId, ...(t ? { targetEnemyId: t } : {}) }, score };
    }
  }
  const biggest = Math.max(0, ...list.map((t) => t.damage));
  if (!whyCannotDodge(run) && c.player.evasionCharges === 0 && biggest > 5) {
    const saved = Math.min(exposed, biggest) * 1.1;
    const perEnergy = saved / Math.max(0.5, dodgeCost(run));
    if (saved > 4 && (!best || perEnergy > best.score)) return { type: 'DODGE_ROLL' };
  }
  return best?.action ?? { type: 'END_TURN' };
}

/** Previews show the card alone, so count what reloading triggers: energy, cards and Guard from passives, gear or Ascendancy. */
function reloadPayoff(run: RunState): number {
  const c = run.combat!;
  let v = 0;
  for (const { trigger: t } of globalTriggers(run, c.activeWeaponSet)) {
    if (t.on !== 'on_reload' || (t.oncePerTurn && c.firedTriggers.includes(t.id))) continue;
    for (const e of t.effects) v += e.kind === 'energy' ? 5 * e.amount : e.kind === 'draw' ? 3 * e.amount : e.kind === 'guard' ? 0.5 * e.amount : 0;
  }
  return v;
}

function scorePlay(run: RunState, card: CombatCard, target: string | undefined, list: readonly Threat[], exposed: number): number {
  const c = run.combat!;
  const p = previewCardResolution(run, card, target, false);
  const danger = exposed >= (run.hp + c.player.energyShield) * 0.5 ? 1.6 : 1.1;
  let v = 0;
  for (const [id, d] of Object.entries(p.enemies)) {
    const before = c.enemies.find((e) => e.id === id)!;
    const threat = list.find((t) => t.enemy.id === id)?.damage ?? 0;
    v += before.hp - d.hpAfter + (before.energyShield - d.esAfter) * 0.8 + (before.guard - d.guardAfter) * 0.4;
    if (d.kills) v += 6 + threat * danger;
    else {
      if (d.locks.length > 0) v += 4 + threat * danger;
      else for (const [a, b] of [[d.stunAfter, before.stunBuildup], [d.freezeAfter, before.freezeBuildup], [d.electrocuteAfter, before.electrocuteBuildup]]) v += (Math.max(0, a - b) / 100) * 9;
      const newDoom = d.doomAfter - before.doom;
      if (newDoom > 0) v += d.doomAfter >= d.hpAfter + d.guardAfter + d.esAfter ? d.hpAfter + 6 + threat : newDoom * 0.65;
    }
  }
  for (const s of p.steps) {
    if (s.kind === 'enemy_dot') v += Math.min(s.perTurn * s.turns, c.enemies.find((e) => e.id === s.targetId)?.hp ?? 0) * 0.7;
    if (s.kind === 'enemy_status') {
      const e = c.enemies.find((x) => x.id === s.targetId);
      const threat = list.find((t) => t.enemy.id === s.targetId)?.damage ?? 0;
      if (s.status === 'vulnerable') v += Math.min(e?.hp ?? 0, 6) * Math.min(2, s.turns);
      if (s.status === 'weak' || s.status === 'enfeeble') v += threat * 0.25 * danger + 1;
    }
    if (s.kind === 'self_status') {
      const long = s.turns === -1 ? Math.max(0.3, 1.6 - c.turn * 0.2) * (c.kind === 'normal' ? 0.6 : 1.3) : 0.35;
      const worth = { might: 5, fury: 0.45, fortify: 0.9, focus: 0.18, thorns: 1.2, regen: 4, energized: 14, steadfast: 8 }[s.status as 'might'] ?? 0;
      v += worth * s.value * long;
    }
    if (s.kind === 'draw') v += 3 * s.amount;
    if (s.kind === 'energy') v += 5 * s.amount;
    if (s.kind === 'heal') v += Math.min(run.maxHp - run.hp, s.amount) * 1.1;
    if (s.kind === 'self_damage') v -= s.amount * 1.1;
    if (s.kind === 'evasion') v += Math.min(exposed, Math.max(0, ...list.map((t) => t.damage))) * danger + 1.5;
    if (s.kind === 'reload') v += Math.max(0, c.player.maxAmmo - c.player.ammo) * 1.6 - 1 + reloadPayoff(run);
    if (s.kind === 'ammo') v += c.player.ammo < c.player.maxAmmo ? 1.5 : 0;
    if (s.kind === 'companion' && s.action === 'empower') v += s.amount * 3;
    if (s.kind === 'companion' && s.action === 'summon') v += 6;
    if (s.kind === 'companion' && s.action === 'heal') v += 0.8;
    if (s.kind === 'armor_break') v += 1;
  }
  v += Math.min(p.guard, exposed) * danger + Math.max(0, p.guard - exposed) * 0.05;
  v += Math.min(p.energyShield, c.player.maxEnergyShield - c.player.energyShield) * 0.7;
  v -= p.cost.hp * 1.3;
  return v / Math.max(0.55, p.cost.energy);
}

/* ---------------- rewards & deck building ---------------- */

function cardScore(run: RunState, card: CardInstance): number {
  const def = Cards.get(card.defId);
  const tier = { Common: 2, Uncommon: 4, Rare: 6.5, Neutral: 2.2 }[def.tier as 'Common'] ?? 0;
  const synergy = def.archetype === 'core' ? 0 : Math.min(3, run.deck.filter((c) => Cards.get(c.defId).archetype === def.archetype).length * 0.6);
  const aoe = def.tags.includes('AoE') && run.deck.filter((c) => Cards.get(c.defId).tags.includes('AoE')).length < 4 ? 1.2 : 0;
  const guards = run.deck.filter((c) => Cards.get(c.defId).tags.includes('Guard') && !Cards.get(c.defId).starter).length;
  const guard = def.tags.includes('Guard') && guards < 3 ? 1.4 : 0;
  const ammo = def.tags.includes('Ammo') && !def.ammoCost && run.deck.filter((c) => Cards.get(c.defId).effects.some((e) => e.kind === 'reload')).length >= 3 ? -3 : 0;
  return tier + synergy + aoe + guard + ammo + (card.maxSockets - 1) * 0.4 + card.affixes.length * 0.6;
}

const RARITY_RANK = { Normal: 0, Magic: 1, Rare: 2, Unique: 2.5 };
function itemScore(run: RunState, item: EquipmentItem): number {
  const def = Items.get(item.defId);
  const foreign = def.classId && def.classId !== run.classId ? -3 : 0;
  return 1 + RARITY_RANK[item.rarity] + item.affixes.length * 0.5 + foreign;
}
const wants = (run: RunState, item: EquipmentItem): boolean => {
  const worn = run.equipment[item.slot];
  return !worn || itemScore(run, item) > itemScore(run, worn) + 0.4;
};

function reward(run: RunState): GameAction | null {
  const r = run.pendingReward!;
  if (r.gold > 0) return { type: 'CLAIM_REWARD', kind: 'gold' };
  if (r.currencies.length > 0) return { type: 'CLAIM_REWARD', kind: 'currency', id: r.currencies[0] };
  if (r.source === 'treasure') {
    if (r.relicChoices[0] && (!r.equipment || relicScore(r.relicChoices[0]) >= 9 || !wants(run, r.equipment))) return { type: 'CLAIM_REWARD', kind: 'relic', id: r.relicChoices[0] };
    return r.equipment ? { type: 'CLAIM_REWARD', kind: 'equipment' } : null;
  }
  if (r.equipment && wants(run, r.equipment)) return { type: 'CLAIM_REWARD', kind: 'equipment' };
  if (r.cardChoices.length > 0) {
    const best = [...r.cardChoices].sort((a, b) => cardScore(run, b) - cardScore(run, a))[0];
    const threshold = 2 + Math.max(0, run.deck.length - 16) * 0.55;
    if (cardScore(run, best) >= threshold) return { type: 'CLAIM_REWARD', kind: 'card', id: best.instanceId };
    const gem = r.supportChoices.find((s) => bestHost(run, s) !== null);
    if (gem) return { type: 'CLAIM_REWARD', kind: 'support', id: gem };
    return { type: 'CLAIM_REWARD', kind: 'skip' };
  }
  return null;
}

const GEM_VALUE: Partial<Record<string, number>> = { brutality: 5, heavy_swing: 5, executioner: 4, hourglass: 2.5, overpower: 3, glaciation: 3, conduction: 3, chain: 3, culling_strike: 3.5, biting_frost: 2, deadly_poison: 1, persistence: 2, multistrike: 1.5, acceleration: 1.5, inspiration: 2.5, meat_shield: 4 };
function bestHost(run: RunState, supportId: string): CardInstance | null {
  if (!GEM_VALUE[supportId]) return null;
  const support = Supports.get(supportId);
  const value = (card: CardInstance): number => {
    const def = Cards.get(card.defId);
    if (support.modifiers.length > 0 && !dealsDamage(def)) return -1;
    if (supportId === 'brutality' && !def.effects.some((e) => e.kind === 'damage' && e.type === 'Physical')) return -1;
    if (supportId === 'deadly_poison' && !def.effects.some((e) => e.kind === 'dot' && e.dot === 'poison')) return -1;
    if (supportId === 'inspiration' && def.cost < 2) return -1;
    if (supportId === 'multistrike' && def.cost > 1) return -1;
    return def.cost * 2 + (def.tags.includes('AoE') ? 1 : 0) + (def.starter ? -1 : 1);
  };
  return run.deck.filter((c) => supportIllegalReason(cardTags(c), c.socketedSupportIds, c.maxSockets, supportId) === null && value(c) >= 0 && Cards.get(c.defId).tier !== 'Quest' && !['Status', 'Curse'].includes(Cards.get(c.defId).tier)).sort((a, b) => value(b) - value(a))[0] ?? null;
}

/** Free build actions: gems, spirits and passive points. */
function build(run: RunState): GameAction | null {
  for (const supportId of run.supportInventory) {
    const host = bestHost(run, supportId);
    if (host && whyCannotSocket(run, 'card', host.instanceId, supportId) === null) return { type: 'SOCKET_SUPPORT', targetKind: 'card', targetId: host.instanceId, supportId };
  }
  const order = SPIRIT_PRIORITY[run.classId].filter((id) => run.spiritCards.some((s) => s.defId === id));
  // Fill the Spirit budget greedily by priority, then toggle towards that exact set.
  let budget = run.maxSpirit;
  const wanted = order.filter((id) => {
    const cost = spiritCost(run, run.spiritCards.find((s) => s.defId === id)!);
    if (cost > budget) return false;
    budget -= cost;
    return true;
  });
  const drop = run.spiritCards.find((s) => s.active && !wanted.includes(s.defId));
  if (drop) return { type: 'TOGGLE_SPIRIT_CARD', defId: drop.defId };
  const add = wanted.find((id) => !run.spiritCards.find((s) => s.defId === id)!.active && whyCannotToggleSpirit(run, id) === null);
  if (add) return { type: 'TOGGLE_SPIRIT_CARD', defId: add };
  return passive(run);
}

function passive(run: RunState): GameAction | null {
  const t = run.passiveTree;
  // A free slot in the shorter Weapon Set branch costs nothing, so fill it.
  for (const mode of ['set1', 'set2'] as const) {
    const own = mode === 'set1' ? t.allocatedSet1 : t.allocatedSet2;
    if (own.length >= weaponPoints(t)) continue;
    const node = Passives.all.find((n) => n.kind !== 'keystone' && whyCannotAllocate(t, n.id, mode) === null);
    if (node) return { type: 'ALLOCATE_PASSIVE', nodeId: node.id, mode };
  }
  if (t.unspentPoints <= 0) return null;
  for (const target of PASSIVE_PLAN[run.classId]) {
    const steps = pathTo(t, target);
    if (steps && steps.length > 0 && whyCannotAllocate(t, steps[0], 'shared') === null) return { type: 'ALLOCATE_PASSIVE', nodeId: steps[0], mode: t.allocatedShared.length > 20 && weaponPoints(t) < 4 ? 'set1' : 'shared' };
  }
  const any = Passives.all.find((n) => n.kind !== 'keystone' && whyCannotAllocate(t, n.id, 'shared') === null);
  return any ? { type: 'ALLOCATE_PASSIVE', nodeId: any.id, mode: 'shared' } : null;
}

/* ---------------- map, events, shops ---------------- */

function path(run: RunState): GameAction | null {
  const hp = run.hp / run.maxHp;
  const value = (n: MapNode): number => {
    const w: Record<NodeType, number> = {
      combat: hp > 0.5 ? 3 : 1, elite: hp > 0.8 && run.floor % 15 > 5 ? 4 : hp > 0.6 ? 1 : -6, event: 2.4, campfire: hp < 0.6 ? 6 : 2.6,
      merchant: run.gold > 110 ? 4 : 1, treasure: 6, boss: 0,
    };
    return w[n.type];
  };
  const byId = new Map(run.map.nodes.map((n) => [n.id, n]));
  const look = (id: string, depth: number): number => {
    const n = byId.get(id)!;
    return value(n) + (depth > 0 && n.next.length > 0 ? 0.75 * Math.max(...n.next.map((x) => look(x, depth - 1))) : 0);
  };
  const options = reachableNodes(run.map);
  const best = [...options].sort((a, b) => look(b, 3) - look(a, 3))[0];
  return best ? { type: 'MOVE_TO_NODE', nodeId: best } : null;
}

function pickupScore(run: RunState, e: PickupEffect): number {
  const hp = run.hp / run.maxHp;
  switch (e.kind) {
    case 'gold': return e.amount / 22;
    case 'hp': return e.amount * (hp < 0.5 ? 0.9 : 0.35);
    case 'hp_pct': return (e.amount / 100) * run.maxHp * (hp < 0.6 ? 0.8 : 0.2);
    case 'max_hp': return e.amount * 0.5;
    case 'card': return -2.2;
    case 'quest': return run.act < 3 ? 1 : -1;
    case 'random_card': return { Common: 1, Uncommon: 2.5, Rare: 5 }[e.tier];
    case 'remove_card': return e.pool === 'starter' ? 3 : 2;
    case 'support': return 2.5;
    case 'currency': case 'random_currency': return 1.5 * e.amount;
    case 'equipment': return e.unique ? 5 : 3;
    case 'passive_points': return 3 * e.amount;
    case 'flask_charges': return e.amount / 15;
    case 'socket_random': return 1;
    case 'transform_starters': return 1.5;
    case 'relic': return 5;
    case 'elite_fight': return hp > 0.8 ? 3 : -6;
  }
}
function event(run: RunState): GameAction {
  const ev = run.activeEvent!;
  if (ev.resolved) return { type: 'LEAVE_EVENT' };
  const options = Events.get(ev.eventId).options;
  let best = 0;
  let bestScore = -Infinity;
  options.forEach((o, i) => {
    if (eventOptionBlocked(run, o)) return;
    const sum = (list: readonly PickupEffect[]): number => list.reduce((s, e) => s + pickupScore(run, e), 0);
    const score = o.gamble ? (sum(o.effects) * o.gamble.pct + sum(o.gamble.elseEffects) * (100 - o.gamble.pct)) / 100 : sum(o.effects);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return { type: 'EVENT_CHOICE', optionIndex: best };
}

function campfire(run: RunState): GameAction {
  const fire = run.campfire!;
  if (fire.committed === 'none' && run.hp < run.maxHp * 0.62) return { type: 'CAMPFIRE_ACTION', choice: 'rest' };
  const quest = run.deck.find((c) => isQuest(c));
  for (const orb of CURRENCY_IDS) {
    if (run.currencies[orb] <= 0) continue;
    const cards = run.deck.filter((c) => whyCannotCraft(orb, { kind: 'card', card: c }) === null && dealsDamage(Cards.get(c.defId)) && (orb !== 'vaal' || Cards.get(c.defId).starter));
    const card = cards.sort((a, b) => Cards.get(b.defId).cost * (Cards.get(b.defId).starter ? 0.6 : 1) - Cards.get(a.defId).cost * (Cards.get(a.defId).starter ? 0.6 : 1))[0];
    if (card) return { type: 'APPLY_CURRENCY', orb, targetKind: 'card', targetId: card.instanceId };
    const item = Object.values(run.equipment).find((e) => e && orb !== 'vaal' && whyCannotCraft(orb, { kind: 'equipment', item: e }) === null);
    if (item) return { type: 'APPLY_CURRENCY', orb, targetKind: 'equipment', targetId: item.instanceId };
  }
  if (fire.committed !== 'none') return { type: 'CAMPFIRE_ACTION', choice: 'craft_done' };
  if (quest && run.hp > run.maxHp * 0.8) return { type: 'CAMPFIRE_ACTION', choice: 'advance_quest', questCardId: quest.instanceId };
  return { type: 'CAMPFIRE_ACTION', choice: 'rest' };
}

function merchant(run: RunState): GameAction | null {
  const m = run.merchantState!;
  const curse = run.deck.find((c) => Cards.get(c.defId).tier === 'Curse');
  const starter = run.deck.find((c) => Cards.get(c.defId).starter === 4 && c.socketedSupportIds.length === 0);
  const cut = curse ?? starter;
  if (cut && !m.removalUsed && run.gold >= removalCost(run)) return { type: 'MERCHANT_REMOVE_CARD', cardInstanceId: cut.instanceId };
  const scored = m.items.map((item, i) => {
    if (item.sold || run.gold < item.price) return { i, v: -1 };
    if (item.kind === 'card') return { i, v: cardScore(run, item.card) - 4.5 - Math.max(0, run.deck.length - 20) * 0.4 };
    if (item.kind === 'equipment') return { i, v: wants(run, item.item) ? 2.5 : -1 };
    if (item.kind === 'support') return { i, v: bestHost(run, item.supportId) ? 1.5 : -1 };
    return { i, v: item.orb === 'transmute' || item.orb === 'regal' ? 0.6 : 0.2 };
  }).sort((a, b) => b.v - a.v);
  return scored[0] && scored[0].v > 0 ? { type: 'MERCHANT_BUY', itemIndex: scored[0].i } : null;
}
