import { Cards, Enemies, Spirits } from '../content';
import { cardTags, getCardCost, hasKeyword, hpIsProtected, isCraftable, whyUnplayable } from './cards';
import {
  addStatus, cardSpec, computeEnemyHit, evasionOutcome, floorSafe, getStatus, hasStatus, lockField, resolveEffects,
  resolveFlatHit, type HitStep, type ResolutionStep, type ResolveSpec,
} from './damage';
import { flatStat, globalModifiers, globalTriggers, hasFlag, reservedCompanion, statTotals, increasedMult, supportBehavior, supportModifiers, waystoneValue, type ActiveTrigger } from './modifiers';
import { chance, pick, shuffle, streamFn, type RandomFn } from './rng';
import { deriveStats, MAX_HAND } from './stats';
import type {
  AfflictionId, CardInstance, CombatCard, CombatState, CompanionDef, DamageType, EncounterKind, EnemyMove, EnemyState, LockId,
  Modifier, QuestObjective, RunState, Tag, Trigger, TriggerEvent, VisualEvent, WeaponSet,
} from './types';

export const QUEUE_CAP = 50;
export const PLAYER_ID = 'player';
export const COMPANION_ID = 'companion';

export const AFFLICTIONS: Record<AfflictionId, { name: string; description: string }> = {
  mana_siphoned: { name: 'Mana Siphoned', description: 'Costs 1 more Energy. Clears when played.' },
  volatile: { name: 'Volatile', description: 'If still in hand at end of turn, burns you for 4 Fire damage. Clears when played.' },
  shackled: { name: 'Shackled', description: 'Cannot be played this turn. Stays in hand; the chains break at end of turn.' },
  withered: { name: 'Withered', description: 'Deals 25% Less damage. Clears when played.' },
  hexed: { name: 'Hexed', description: 'Lose 2 HP when played. Clears when played.' },
};

type QueueItem =
  | { kind: 'card'; card: CombatCard; targetId?: string; pass: number; auto: boolean }
  | { kind: 'trigger'; active: ActiveTrigger; targetId?: string }
  | { kind: 'ailment'; lock: LockId; enemyId: string }
  | { kind: 'death'; enemy: EnemyState; overkill: number; frozen: boolean }
  | { kind: 'explosion'; amount: number; damageType: DamageType; sourceId: string };

/** Working context for one player action. */
interface Ctx {
  run: RunState;
  c: CombatState;
  events: VisualEvent[];
  queue: QueueItem[];
  processed: number;
  capped: boolean;
  rand: RandomFn;
  modCache: Partial<Record<WeaponSet, Modifier[]>>;
  trigCache: Partial<Record<WeaponSet, ActiveTrigger[]>>;
}

function makeCtx(run: RunState, events: VisualEvent[]): Ctx {
  if (!run.combat) throw new Error('No active combat');
  return { run, c: run.combat, events, queue: [], processed: 0, capped: false, rand: streamFn(run.rng, 'combat'), modCache: {}, trigCache: {} };
}
const modsOf = (x: Ctx): Modifier[] => (x.modCache[x.c.activeWeaponSet] ??= globalModifiers(x.run, x.c.activeWeaponSet));
const trigsOf = (x: Ctx): ActiveTrigger[] => (x.trigCache[x.c.activeWeaponSet] ??= globalTriggers(x.run, x.c.activeWeaponSet));

/* ------------------------------------------------------------------ */
/* FIFO queue                                                          */
/* ------------------------------------------------------------------ */

function fire(x: Ctx, on: TriggerEvent, targetId?: string): void {
  for (const active of trigsOf(x)) {
    const t: Trigger = active.trigger;
    if (t.on !== on) continue;
    if (t.onTurn !== undefined && t.onTurn !== x.c.turn) continue;
    if (t.every !== undefined && x.c.turn % t.every !== 0) continue;
    if (t.oncePerTurn) {
      if (x.c.firedTriggers.includes(t.id)) continue;
      x.c.firedTriggers.push(t.id);
    }
    if (t.chance !== undefined && !chance(x.rand, t.chance)) continue;
    x.queue.push({ kind: 'trigger', active, targetId });
  }
}

/** Processes strictly first-in first-out. A single action may process at most QUEUE_CAP items. */
function drain(x: Ctx): void {
  while (x.queue.length > 0) {
    if (x.c.outcome === 'lost') {
      x.queue.length = 0;
      return;
    }
    if (x.processed >= QUEUE_CAP) {
      x.queue.length = 0;
      if (!x.capped) x.events.push({ type: 'LOOP_CAP_REACHED' });
      x.capped = true;
      return;
    }
    x.processed++;
    processItem(x, x.queue.shift()!);
  }
}

function processItem(x: Ctx, item: QueueItem): void {
  switch (item.kind) {
    case 'card': {
      const spec = cardSpec(x.run, item.card, item.targetId, item.pass, modsOf(x), item.auto);
      commit(x, resolveEffects(x.run, spec, { crit: 'roll', rand: x.rand }).steps, spec.tags);
      if (item.pass === 0 && supportBehavior(item.card.socketedSupportIds).companionIntercept) meatShield(x);
      return;
    }
    case 'trigger': {
      if (x.c.enemies.length === 0 && item.active.trigger.on !== 'on_combat_win' && !item.active.trigger.effects.some(isSelfEffect)) return;
      const tags = item.active.trigger.tags ?? [];
      const spec: ResolveSpec = {
        effects: item.active.trigger.effects, tags, mods: [...modsOf(x), ...item.active.extraMods],
        behavior: { extraTurns: item.active.extraTurns }, targetId: item.targetId, baseCrit: 0, extraMore: [],
        fromCard: false, firstCard: false, firstSpell: false, chaosConversion: false,
      };
      commit(x, resolveEffects(x.run, spec, { crit: 'off', rand: x.rand }).steps, tags);
      return;
    }
    case 'ailment': {
      fire(x, item.lock === 'stun' ? 'on_stun' : item.lock === 'freeze' ? 'on_freeze' : 'on_electrocute', item.enemyId);
      if (item.lock === 'stun') progressQuest(x.run, 'stun', x.events);
      if (item.lock === 'freeze') castOnFreeze(x, item.enemyId);
      return;
    }
    case 'death': {
      resolveDeath(x, item.enemy, item.overkill, item.frozen);
      return;
    }
    case 'explosion': {
      for (const e of [...x.c.enemies]) flatDamage(x, e, item.amount, item.damageType);
    }
  }
}
const isSelfEffect = (e: { kind: string; to?: string }): boolean => ['guard', 'es', 'heal', 'energy', 'draw', 'ammo', 'evasion', 'flask', 'cure', 'reload', 'self_damage'].includes(e.kind) || e.to === 'self';

function castOnFreeze(x: Ctx, enemyId: string): void {
  for (const pile of [x.c.hand, x.c.drawPile, x.c.discardPile]) {
    for (const card of [...pile]) {
      if (card.triggeredThisTurn || card.cooldown > 0 || !supportBehavior(card.socketedSupportIds).triggerOnFreeze) continue;
      card.triggeredThisTurn = true;
      pile.splice(pile.indexOf(card), 1);
      x.queue.push({ kind: 'card', card, targetId: enemyId, pass: 0, auto: true });
      x.events.push({ type: 'CARD_PLAYED', cardId: card.defId, tags: cardTags(card), targetId: enemyId });
      settleCard(x, card);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Committing resolution steps                                         */
/* ------------------------------------------------------------------ */

const findEnemy = (x: Ctx, id: string): EnemyState | undefined => x.c.enemies.find((e) => e.id === id);

function commit(x: Ctx, steps: readonly ResolutionStep[], tags: readonly Tag[]): void {
  const p = x.c.player;
  for (const st of steps) {
    if (x.c.outcome === 'lost') return;
    switch (st.kind) {
      case 'hit': commitHit(x, st, tags); break;
      case 'enemy_status': {
        const e = findEnemy(x, st.targetId);
        if (e) addStatus(e.statuses, st.status, st.value, st.turns);
        break;
      }
      case 'enemy_dot': {
        const e = findEnemy(x, st.targetId);
        if (!e) break;
        e.dots.push({ id: st.dot, perTurn: st.perTurn, turns: st.turns });
        x.events.push({ type: 'AILMENT_APPLIED', targetId: e.id, ailment: st.dot, triggered: false });
        break;
      }
      case 'consume_dot': {
        const e = findEnemy(x, st.targetId);
        if (e) e.dots = e.dots.filter((d) => d.id !== st.dot);
        break;
      }
      case 'doom': {
        const e = findEnemy(x, st.targetId);
        if (!e) break;
        e.doom += st.amount;
        x.events.push({ type: 'AILMENT_APPLIED', targetId: e.id, ailment: 'doom', triggered: false });
        break;
      }
      case 'buildup': {
        const e = findEnemy(x, st.targetId);
        if (!e) break;
        e[lockField(st.lock)] = st.after;
        if (st.locked) applyLock(x, e, st.lock);
        break;
      }
      case 'armor_break': {
        const e = findEnemy(x, st.targetId);
        if (e) setArmor(x, e, st.armorAfter);
        break;
      }
      case 'guard': gainGuard(x, st.amount); break;
      case 'es': p.energyShield = Math.min(p.maxEnergyShield, p.energyShield + st.amount); break;
      case 'heal': healPlayer(x, st.amount); break;
      case 'draw': drawCards(x, st.amount); break;
      case 'energy': if (!hasFlag(modsOf(x), 'bloodMagic')) p.energy += st.amount; break;
      case 'ammo': p.ammo = Math.min(p.maxAmmo, p.ammo + st.amount); break;
      case 'reload': p.ammo = p.maxAmmo; fire(x, 'on_reload'); break;
      case 'evasion': p.evasionCharges += st.amount; break;
      case 'flask': gainFlaskCharges(x.run, st.amount); break;
      case 'cure': {
        const worst = [...p.dots].sort((a, b) => b.perTurn * b.turns - a.perTurn * a.turns)[0];
        if (worst) p.dots.splice(p.dots.indexOf(worst), 1);
        break;
      }
      case 'self_damage': loseHp(x, st.amount); break;
      case 'self_status': addStatus(p.statuses, st.status, st.value, st.turns); break;
      case 'companion': commitCompanion(x, st.action, st.amount); break;
      case 'add_card': {
        for (let i = 0; i < st.count; i++) addTempCard(x, st.cardId, st.pile);
        break;
      }
    }
  }
}

function commitHit(x: Ctx, st: HitStep, tags: readonly Tag[]): void {
  const e = findEnemy(x, st.targetId);
  if (!e) return;
  if (st.evaded) {
    e.evasion = Math.max(0, e.evasion - 1);
    x.events.push({ type: 'EVADED', targetId: e.id });
    return;
  }
  const mods = modsOf(x);
  const frozen = e.locks.freeze;
  const doomBefore = e.doom;
  e.guard -= st.layers.guardLost;
  e.energyShield -= st.layers.esLost;
  e.hp -= st.layers.hpLost;
  if (st.culled) e.hp = 0;
  x.run.stats.totalDamageDealt += st.layers.esLost + st.layers.hpLost;
  x.events.push({ type: 'DAMAGE_DEALT', targetId: e.id, amount: st.damage, damageType: st.damageType, crit: st.crit, blocked: st.layers.guardLost });
  if (st.consumedFreeze) {
    e.locks.freeze = false;
    progressQuest(x.run, 'shatter', x.events);
    fire(x, 'on_shatter', e.id);
  }
  e.stunBuildup = st.buildupAfter.stun;
  e.freezeBuildup = st.buildupAfter.freeze;
  e.electrocuteBuildup = st.buildupAfter.electrocute;
  if (st.aftershock > 0) x.c.aftershocks.push({ targetId: e.id, damage: st.aftershock, damageType: st.damageType });
  if (st.crit) {
    fire(x, 'on_crit', e.id);
    const selfFire = flatStat(mods, 'critSelfFire');
    if (selfFire > 0) damagePlayerRaw(x, mitigatedSelfFire(x, selfFire));
  }
  const life = tags.includes('Attack') ? flatStat(mods, 'lifeOnAttackHit') : 0;
  if (life > 0) healPlayer(x, life);
  for (const lock of st.locked) applyLock(x, e, lock);
  if (st.armorAfter !== e.armor) setArmor(x, e, st.armorAfter);
  if (e.hp <= 0) killEnemy(x, e, st.layers.overkill, frozen && !st.consumedFreeze, doomBefore);
}

const mitigatedSelfFire = (x: Ctx, amount: number): number => floorSafe(amount * (1 - Math.min(75, Math.max(-50, x.c.player.resistances.Fire)) / 100));

function applyLock(x: Ctx, e: EnemyState, lock: LockId): void {
  e.locks[lock] = true;
  e[lockField(lock)] = 0;
  x.events.push({ type: 'AILMENT_APPLIED', targetId: e.id, ailment: lock, triggered: true });
  x.queue.push({ kind: 'ailment', lock, enemyId: e.id });
}

function setArmor(x: Ctx, e: EnemyState, armor: number): void {
  const crossed = e.armor >= 0 && armor < 0;
  e.armor = armor;
  if (!crossed) return;
  fire(x, 'on_armor_break', e.id);
  const implode = flatStat(modsOf(x), 'implodingImpacts');
  if (implode > 0 && !e.implodedThisTurn) {
    e.implodedThisTurn = true;
    x.queue.push({ kind: 'explosion', amount: implode, damageType: 'Physical', sourceId: e.id });
  }
}

function flatDamage(x: Ctx, e: EnemyState, amount: number, type: DamageType, opts: { mitigated?: boolean; stun?: boolean } = {}): void {
  const r = resolveFlatHit(e, amount, type, opts);
  if (r.damage <= 0) return;
  const frozen = e.locks.freeze;
  e.guard -= r.layers.guardLost;
  e.energyShield -= r.layers.esLost;
  e.hp -= r.layers.hpLost;
  x.run.stats.totalDamageDealt += r.layers.esLost + r.layers.hpLost;
  x.events.push({ type: 'DAMAGE_DEALT', targetId: e.id, amount: r.damage, damageType: type, crit: false, blocked: r.layers.guardLost });
  if (opts.stun && e.hp > 0 && !e.locks.stun && e.immunity.stun === 0) {
    e.stunBuildup += (r.damage / e.ailmentThreshold) * 100;
    if (e.stunBuildup >= 100) applyLock(x, e, 'stun');
  }
  if (e.hp <= 0) killEnemy(x, e, r.layers.overkill, frozen, e.doom);
}

/** Removal is immediate; everything that reacts to the death goes through the queue. */
function killEnemy(x: Ctx, e: EnemyState, overkill: number, frozen: boolean, doom: number): void {
  const i = x.c.enemies.findIndex((o) => o.id === e.id);
  if (i < 0) return;
  x.c.enemies.splice(i, 1);
  const snapshot: EnemyState = { ...e, hp: 0, doom, statuses: [], dots: e.dots.map((d) => ({ ...d })), locks: { ...e.locks }, immunity: { ...e.immunity }, rareMods: [...e.rareMods], resistances: { ...e.resistances } };
  // Bookkeeping that must survive even if the queue cap drops later items.
  if (e.tier === 'elite') {
    x.run.stats.elitesSlain++;
    progressQuest(x.run, 'elite', x.events);
  }
  if (e.tier === 'boss') x.run.stats.bossesSlain++;
  gainFlaskCharges(x.run, Math.max(0, 15 - waystoneValue(x.run, 'lessFlaskCharges') + flatStat(modsOf(x), 'flaskOnKill')));
  const mods = modsOf(x);
  x.events.push({ type: 'ENEMY_DIED', enemyId: e.id, ...(doom > 0 && hasFlag(mods, 'ruptureSoul') ? { explosionType: 'Chaos' as const } : {}) });
  x.queue.push({ kind: 'death', enemy: snapshot, overkill, frozen });
}

function resolveDeath(x: Ctx, dead: EnemyState, overkill: number, frozen: boolean): void {
  const mods = modsOf(x);
  if (frozen) {
    progressQuest(x.run, 'shatter', x.events);
    fire(x, 'on_shatter');
  }
  fire(x, 'on_kill');
  if (hasFlag(mods, 'heraldOfAsh') && overkill > 0) {
    const spirit = x.run.spiritCards.find((s) => s.defId === 's_herald_of_ash');
    const more = statTotals([...mods, ...supportModifiers(spirit?.socketedSupportIds ?? [])], 'igniteDamage', { tags: ['Fire', 'Attack', 'AoE', 'Spirit'], weaponSet: x.c.activeWeaponSet });
    const turns = 3 + (supportBehavior(spirit?.socketedSupportIds ?? []).extraTurns ?? 0);
    const perTurn = Math.max(1, floorSafe((overkill / 3) * increasedMult(more.increased)));
    for (const e of x.c.enemies) {
      e.dots.push({ id: 'ignite', perTurn, turns });
      x.events.push({ type: 'AILMENT_APPLIED', targetId: e.id, ailment: 'ignite', triggered: false });
    }
  }
  const rupture = flatStat(mods, 'ruptureSoul');
  if (rupture > 0 && dead.doom > 0) x.queue.push({ kind: 'explosion', amount: (dead.maxHp * rupture) / 100, damageType: 'Chaos', sourceId: dead.id });
  const zeal = flatStat(mods, 'zealousInquisition');
  if (zeal > 0 && (dead.tier !== 'standard' || chance(x.rand, 30))) x.queue.push({ kind: 'explosion', amount: (dead.maxHp * zeal) / 100, damageType: 'Physical', sourceId: dead.id });
  // Contagion: a Poisoned, Doomed corpse passes on half its Doom.
  if (dead.doom > 1 && dead.dots.some((d) => d.id === 'poison')) {
    for (const e of x.c.enemies) {
      e.doom += Math.floor(dead.doom / 2);
      x.events.push({ type: 'AILMENT_APPLIED', targetId: e.id, ailment: 'doom', triggered: false });
    }
  }
  for (const e of x.c.enemies) if (e.rareMods.includes('rm_soul_eater')) addStatus(e.statuses, 'might', 3, -1);
  if (dead.rareMods.includes('rm_volatile_core')) damagePlayerRaw(x, mitigatedSelfFire(x, 8));
  const volatile = waystoneValue(x.run, 'volatileElites');
  if (volatile > 0 && dead.tier === 'elite') damagePlayerRaw(x, mitigatedSelfFire(x, volatile));
}

/* ------------------------------------------------------------------ */
/* Player side helpers                                                 */
/* ------------------------------------------------------------------ */

function gainGuard(x: Ctx, amount: number): void {
  if (amount <= 0) return;
  x.c.player.guard += amount;
  x.events.push({ type: 'GUARD_GAINED', targetId: PLAYER_ID, amount });
}
function healPlayer(x: Ctx, amount: number): void {
  const before = x.run.hp;
  x.run.hp = Math.min(x.run.maxHp, x.run.hp + amount);
  if (x.run.hp > before) x.events.push({ type: 'HEALED', targetId: PLAYER_ID, amount: x.run.hp - before });
}
/** Self-inflicted loss: bypasses Guard and ES but can never kill. */
function loseHp(x: Ctx, amount: number): void {
  if (hpIsProtected(x.run, modsOf(x))) return;
  const lost = Math.min(amount, x.run.hp - 1);
  if (lost <= 0) return;
  x.run.hp -= lost;
  x.events.push({ type: 'DAMAGE_DEALT', targetId: PLAYER_ID, amount: lost, damageType: 'Physical', crit: false, blocked: 0 });
}
/** Already-mitigated damage through Guard -> ES -> HP (explosions, crit backlash). */
function damagePlayerRaw(x: Ctx, dmg: number): void {
  if (dmg <= 0) return;
  applyToPlayer(x, dmg, 0, 0, 'Fire');
}

export function gainFlaskCharges(run: RunState, amount: number): void {
  for (const slot of ['life_flask', 'utility_flask'] as const) {
    const f = run.equipment[slot];
    if (f && f.charges !== undefined && f.maxCharges !== undefined) f.charges = Math.max(0, Math.min(f.maxCharges, f.charges + amount));
  }
}

/**
 * Step 8 for the player: Elemental Ward, Companion, Guard, Energy Shield, HP.
 * Chaos damage slips past Guard unless Turtle Charm is allocated.
 */
function applyToPlayer(x: Ctx, damage: number, chaosPart: number, elementalPart: number, type: DamageType, opts: { dot?: boolean; allowCompanion?: boolean } = {}): { hpLost: number } {
  const p = x.c.player;
  const mods = modsOf(x);
  let chaos = Math.min(chaosPart, damage);
  let other = damage - chaos;

  const ward = Math.min(p.elementalGuard, Math.min(elementalPart, other));
  p.elementalGuard -= ward;
  other -= ward;

  const comp = x.c.companion;
  const compAlive = !!comp && comp.respawnIn === 0 && opts.allowCompanion === true;
  if (compAlive && comp.interceptsHits) {
    const taken = Math.min(comp.hp, other + chaos);
    const fromOther = Math.min(other, taken);
    other -= fromOther;
    chaos -= taken - fromOther;
    damageCompanion(x, taken);
  }

  let guardable = opts.dot ? 0 : other;
  let unguarded = opts.dot ? other + chaos : chaos;
  if (!opts.dot && hasFlag(mods, 'guardVsChaos')) {
    guardable += unguarded;
    unguarded = 0;
  }
  const guardLost = Math.min(p.guard, guardable);
  p.guard -= guardLost;
  let left = guardable - guardLost + unguarded;

  const hound = flatStat(mods, 'hellhound');
  if (left > 0 && hound > 0 && compAlive && comp.respawnIn === 0 && !comp.interceptsHits) {
    const share = Math.min(comp.hp, Math.floor((left * hound) / 100));
    left -= share;
    if (share > 0) damageCompanion(x, share);
  }

  const esLost = Math.min(p.energyShield, left);
  p.energyShield -= esLost;
  left -= esLost;
  const hpLost = Math.min(x.run.hp, left);
  x.run.hp -= hpLost;
  // Soulless Form: a hit that Guard at least partly absorbed does not interrupt ES regeneration.
  if (esLost + hpLost > 0 && !(guardLost > 0 && hasFlag(mods, 'soullessForm'))) x.c.tookUnblockedDamageLastTurn = true;
  x.events.push({ type: 'DAMAGE_DEALT', targetId: PLAYER_ID, amount: esLost + hpLost, damageType: type, crit: false, blocked: guardLost + ward });
  if (x.run.hp <= 0) x.c.outcome = 'lost';
  else if (hpLost > 0) fire(x, 'on_hp_loss');
  return { hpLost };
}

/* ------------------------------------------------------------------ */
/* Companion                                                           */
/* ------------------------------------------------------------------ */

function createCompanion(x: Ctx, def: CompanionDef, spiritId: string, supports: string[]): void {
  const mods = [...modsOf(x), ...supportModifiers(supports)];
  const hpT = statTotals(mods, 'companionHp');
  const maxHp = floorSafe((def.hp + hpT.flat) * increasedMult(hpT.increased) * hpT.more.reduce((a, v) => a * (1 + v / 100), 1));
  x.c.companion = {
    spiritId, name: def.name, hp: maxHp, maxHp, damage: def.damage, hits: def.hits, damageType: def.damageType, tags: [...def.tags],
    bonusDamage: 0, interceptsHits: supportBehavior(supports).companionIntercept === true, respawnTurns: def.respawnTurns, respawnIn: 0, sprite: def.sprite,
  };
}

function commitCompanion(x: Ctx, action: 'heal' | 'summon' | 'empower' | 'intercept' | 'attack', amount: number): void {
  const c = x.c.companion;
  if (action === 'summon') {
    if (!c) {
      const spirit = Spirits.get('s_raise_skeletal_guard');
      createCompanion(x, spirit.companion!, spirit.id, []);
    } else {
      c.respawnIn = 0;
      c.hp = c.maxHp;
    }
    return;
  }
  if (!c || c.respawnIn > 0) return;
  if (action === 'heal') c.hp = Math.min(c.maxHp, c.hp + amount);
  if (action === 'empower') c.bonusDamage += amount;
}

function meatShield(x: Ctx): void {
  const c = x.c.companion;
  if (!c || c.interceptsHits) return;
  c.interceptsHits = true;
  c.maxHp = Math.floor(c.maxHp * 1.4);
  c.hp = Math.min(c.maxHp, Math.floor(c.hp * 1.4));
}

function damageCompanion(x: Ctx, amount: number): void {
  const c = x.c.companion;
  if (!c || c.respawnIn > 0 || amount <= 0) return;
  c.hp = Math.max(0, c.hp - amount);
  x.events.push({ type: 'DAMAGE_DEALT', targetId: COMPANION_ID, amount, damageType: 'Physical', crit: false, blocked: 0 });
  const unstable = hasFlag(modsOf(x), 'minionInstability') && c.hp < c.maxHp * 0.25;
  if (unstable) {
    c.hp = 0;
    x.queue.push({ kind: 'explosion', amount: c.maxHp * 0.5, damageType: 'Fire', sourceId: COMPANION_ID });
  }
  if (c.hp <= 0) c.respawnIn = c.respawnTurns + 1;
}

/** Turn-end damage of the companion, including gear and passive bonuses. */
export function companionDamage(run: RunState, mods: readonly Modifier[] = globalModifiers(run, run.combat?.activeWeaponSet ?? 1)): number {
  const c = run.combat?.companion;
  if (!c) return 0;
  const t = statTotals(mods, 'companionDamage');
  return floorSafe((c.damage + c.bonusDamage + t.flat) * increasedMult(t.increased));
}

function companionAttack(x: Ctx): void {
  const c = x.c.companion;
  if (!c || c.respawnIn > 0) return;
  const spirit = x.run.spiritCards.find((s) => s.defId === c.spiritId);
  const supports = spirit?.socketedSupportIds ?? [];
  const mods = supportModifiers(supports);
  const hound = hasFlag(modsOf(x), 'hellhound');
  for (let h = 0; h < c.hits; h++) {
    if (x.c.enemies.length === 0) return;
    const target = pick(x.rand, x.c.enemies);
    const amount = companionDamage(x.run, modsOf(x));
    const spec: ResolveSpec = {
      effects: [{ kind: 'damage', amount, type: c.damageType }, ...(hound ? [{ kind: 'dot' as const, dot: 'ignite' as const, amount: 4, turns: 2 }] : [])],
      tags: c.tags, mods, behavior: supportBehavior(supports), targetId: target.id, baseCrit: 0, extraMore: [], fromCard: false, firstCard: false, firstSpell: false, chaosConversion: false,
    };
    x.events.push({ type: 'COMPANION_ACTION', damage: amount, targetId: target.id });
    commit(x, resolveEffects(x.run, spec, { crit: 'off', rand: x.rand }).steps, []);
    drain(x);
  }
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

export const toCombatCard = (card: CardInstance): CombatCard => ({ ...card, affixes: card.affixes.map((a) => ({ ...a })), socketedSupportIds: [...card.socketedSupportIds], afflictions: [], cooldown: 0, playsThisCombat: 0, triggeredThisTurn: false });

function addTempCard(x: Ctx, cardId: string, pile: 'hand' | 'draw' | 'discard'): void {
  const card: CombatCard = {
    ...toCombatCard({ instanceId: `t${x.c.nextTempId++}`, defId: cardId, rarity: 'Normal', affixes: [], maxSockets: 0, socketedSupportIds: [], corrupted: false }),
    temporary: true,
  };
  if (pile === 'hand' && x.c.hand.length < MAX_HAND) x.c.hand.push(card);
  else if (pile === 'draw') x.c.drawPile.splice(Math.floor(x.rand() * (x.c.drawPile.length + 1)), 0, card);
  else x.c.discardPile.push(card);
}

/** Index 0 of drawPile is the top. */
function drawCards(x: Ctx, count: number): void {
  let drawn = 0;
  for (let i = 0; i < count && x.c.hand.length < MAX_HAND; i++) {
    if (x.c.drawPile.length === 0) {
      if (x.c.discardPile.length === 0) break;
      x.c.drawPile = shuffle(x.rand, [...x.c.discardPile]);
      x.c.discardPile = [];
    }
    x.c.hand.push(x.c.drawPile.shift()!);
    drawn++;
  }
  if (drawn > 0) x.events.push({ type: 'CARD_DRAWN', count: drawn });
}

/** Sends a resolved card to the right pile and clears single-use afflictions. */
function settleCard(x: Ctx, card: CombatCard): void {
  card.playsThisCombat++;
  card.afflictions = [];
  const behavior = supportBehavior(card.socketedSupportIds);
  card.cooldown = Math.max(Cards.get(card.defId).cooldown ?? 0, behavior.cooldown ?? 0);
  const spent = behavior.exhaustAfterPlays !== undefined && card.playsThisCombat >= behavior.exhaustAfterPlays;
  (spent || hasKeyword(card, 'Exhaust') ? x.c.exhaustPile : x.c.discardPile).push(card);
}

function swapTo(x: Ctx, set: WeaponSet): void {
  if (x.c.activeWeaponSet === set) return;
  x.c.activeWeaponSet = set;
  refreshStats(x);
}

/** Re-reads derived stats after a Weapon Set change; current pools are clamped, never refilled. */
function refreshStats(x: Ctx): void {
  const s = deriveStats(x.run, x.c.activeWeaponSet, modsOf(x));
  const p = x.c.player;
  x.run.maxHp = s.maxHp;
  x.run.hp = Math.min(x.run.hp, s.maxHp);
  p.maxEnergyShield = s.maxEs;
  p.energyShield = Math.min(p.energyShield, s.maxEs);
  p.maxEnergy = s.maxEnergy;
  p.armor = s.armor;
  p.resistances = s.resistances;
  p.maxAmmo = s.maxAmmo;
  p.ammo = Math.min(p.ammo, s.maxAmmo);
}

export function playCard(run: RunState, events: VisualEvent[], instanceId: string, targetEnemyId?: string): boolean {
  const x = makeCtx(run, events);
  const card = x.c.hand.find((k) => k.instanceId === instanceId);
  if (!card || x.c.outcome !== 'ongoing') return false;
  const def = Cards.get(card.defId);
  // The card's weaponSet tag swaps the active set before anything is evaluated.
  const cardSet = def.weaponSet ?? x.c.activeWeaponSet;
  const mods = cardSet === x.c.activeWeaponSet ? modsOf(x) : (x.modCache[cardSet] = globalModifiers(run, cardSet));
  if (whyUnplayable(run, card, mods) !== null) return false;
  if (def.targeting === 'enemy' && targetEnemyId !== undefined && !findEnemy(x, targetEnemyId)) return false;
  const targetId = targetEnemyId ?? x.c.enemies[0]?.id;
  swapTo(x, cardSet);

  const cost = getCardCost(run, card, mods);
  const p = x.c.player;
  p.energy -= cost.energy;
  p.ammo -= cost.ammo;
  if (cost.hp > 0) loseHp(x, cost.hp);
  if (card.afflictions.includes('hexed')) loseHp(x, 2);

  x.c.hand.splice(x.c.hand.indexOf(card), 1);
  const tags = cardTags(card);
  events.push({ type: 'CARD_PLAYED', cardId: card.defId, tags, ...(targetId ? { targetId } : {}) });
  x.queue.push({ kind: 'card', card, targetId, pass: 0, auto: false });
  if (supportBehavior(card.socketedSupportIds).repeatPct) x.queue.push({ kind: 'card', card, targetId, pass: 1, auto: false });
  // The card itself always resolves first, on the state the preview was computed from.
  const plays = x.queue.length;
  for (let i = 0; i < plays && x.c.outcome === 'ongoing'; i++) {
    const item = x.queue.shift()!;
    x.processed++;
    processItem(x, item);
  }
  x.c.cardsPlayedThisTurn++;
  if (tags.includes('Attack')) x.c.attacksPlayedThisTurn++;
  if (tags.includes('Spell')) x.c.spellsPlayedThisTurn++;
  run.stats.cardsPlayed++;
  settleCard(x, card);
  fire(x, 'on_card', targetId);
  if (tags.includes('Attack')) fire(x, 'on_attack', targetId);
  if (tags.includes('Spell')) fire(x, 'on_spell', targetId);
  if (tags.includes('Slam')) fire(x, 'on_slam', targetId);
  drain(x);
  finishIfOver(x);
  return true;
}

/* ------------------------------------------------------------------ */
/* Free actions                                                        */
/* ------------------------------------------------------------------ */

export function dodgeCost(run: RunState): number {
  return hasFlag(globalModifiers(run, run.combat?.activeWeaponSet ?? 1), 'acrobatics') ? 0 : 1;
}
export function whyCannotDodge(run: RunState): string | null {
  const c = run.combat;
  if (!c || c.outcome !== 'ongoing') return 'No active combat';
  if (c.dodgeUsedThisTurn) return 'Already dodged this turn';
  if (c.dodgeCooldown > 0) return 'Heavy Ground: ready next turn';
  const mods = globalModifiers(run, c.activeWeaponSet);
  if (c.turn === 1 && hasFlag(mods, 'noDodgeTurn1')) return 'Plumb Line: not on turn 1';
  if (c.player.energy < dodgeCost(run) && !hasFlag(mods, 'bloodMagic')) return 'Not enough Energy';
  if (hasFlag(mods, 'bloodMagic') && dodgeCost(run) > 0 && run.hp <= 3) return 'Not enough HP';
  return null;
}
export function dodgeRoll(run: RunState, events: VisualEvent[]): boolean {
  if (whyCannotDodge(run) !== null) return false;
  const x = makeCtx(run, events);
  const cost = dodgeCost(run);
  if (hasFlag(modsOf(x), 'bloodMagic')) loseHp(x, cost * 3);
  else x.c.player.energy -= cost;
  x.c.player.evasionCharges += 1;
  x.c.dodgeUsedThisTurn = true;
  if (waystoneValue(run, 'dodgeTax') > 0) x.c.dodgeCooldown = 2;
  return true;
}

export function swapWeaponSet(run: RunState, events: VisualEvent[]): boolean {
  const x = makeCtx(run, events);
  if (x.c.outcome !== 'ongoing' || x.c.swapUsedThisTurn) return false;
  x.c.swapUsedThisTurn = true;
  swapTo(x, x.c.activeWeaponSet === 1 ? 2 : 1);
  return true;
}

export interface FlaskUse { effects: import('./types').CardEffect[]; cost: number }
export function useFlask(run: RunState, events: VisualEvent[], use: FlaskUse, slot: 'life_flask' | 'utility_flask'): boolean {
  const x = makeCtx(run, events);
  const flask = run.equipment[slot];
  if (!flask || x.c.outcome !== 'ongoing' || (flask.charges ?? 0) < use.cost) return false;
  flask.charges = (flask.charges ?? 0) - use.cost;
  const spec: ResolveSpec = { effects: use.effects, tags: [], mods: modsOf(x), behavior: {}, baseCrit: 0, extraMore: [], fromCard: false, firstCard: false, firstSpell: false, chaosConversion: false };
  commit(x, resolveEffects(run, spec, { crit: 'off', rand: x.rand }).steps, []);
  fire(x, 'on_flask');
  drain(x);
  finishIfOver(x);
  return true;
}

/* ------------------------------------------------------------------ */
/* Turn structure                                                      */
/* ------------------------------------------------------------------ */

export function startCombat(run: RunState, enemies: EnemyState[], kind: EncounterKind, goldPool: number, events: VisualEvent[]): void {
  const s = deriveStats(run, 1);
  const rand = streamFn(run.rng, 'combat');
  const cards = shuffle(rand, run.deck.map(toCombatCard));
  const innate = cards.filter((k) => hasKeyword(k, 'Innate'));
  run.combat = {
    kind, turn: 0, activeWeaponSet: 1,
    player: {
      energy: 0, maxEnergy: s.maxEnergy, guard: 0, elementalGuard: 0, energyShield: s.maxEs, maxEnergyShield: s.maxEs,
      armor: s.armor, resistances: s.resistances, evasionCharges: 0, ammo: s.maxAmmo, maxAmmo: s.maxAmmo, statuses: [], dots: [],
    },
    companion: null, enemies, drawPile: [...innate, ...cards.filter((k) => !innate.includes(k))], hand: [], discardPile: [], exhaustPile: [],
    tookUnblockedDamageLastTurn: false, cardsPlayedThisTurn: 0, attacksPlayedThisTurn: 0, spellsPlayedThisTurn: 0,
    dodgeUsedThisTurn: false, dodgeCooldown: 0, swapUsedThisTurn: false, aftershocks: [], firedTriggers: [], goldPool, nextTempId: 1, outcome: 'ongoing',
  };
  const x = makeCtx(run, events);
  const mods = modsOf(x);
  x.c.player.elementalGuard = flatStat(mods, 'elementalWard');
  const companion = reservedCompanion(run, mods);
  if (companion) createCompanion(x, companion.def, companion.spiritId, companion.supports);
  if (waystoneValue(run, 'startAfflicted') > 0) {
    const pool = x.c.drawPile.filter(isCraftable);
    if (pool.length > 0) pick(rand, pool).afflictions.push('mana_siphoned');
  }
  if (enemies.some((e) => e.rareMods.includes('rm_hexer'))) addStatus(x.c.player.statuses, 'weak', 1, 2);
  fire(x, 'combat_start');
  drain(x);
  beginPlayerTurn(x);
  finishIfOver(x);
}

function beginPlayerTurn(x: Ctx): void {
  const { c, run } = x;
  const p = c.player;
  c.turn++;
  c.firedTriggers = [];
  const mods = modsOf(x);
  const staggered = hasStatus(p.statuses, 'staggered') ? 1 : 0;
  p.statuses = p.statuses.filter((s) => s.id !== 'staggered');
  p.energy = hasFlag(mods, 'bloodMagic') ? 0 : Math.max(0, p.maxEnergy + getStatus(p.statuses, 'energized') - staggered);

  const retain = hasStatus(p.statuses, 'steadfast') ? 100 : Math.min(100, flatStat(mods, 'guardRetain'));
  if (c.turn > 1) p.guard = Math.floor((p.guard * retain) / 100);
  if (c.turn > 1) {
    if (!c.tookUnblockedDamageLastTurn || hasFlag(mods, 'chaosInoculation')) p.energyShield = Math.min(p.maxEnergyShield, p.energyShield + Math.floor(p.maxEnergyShield * 0.4));
    p.elementalGuard = Math.min(flatStat(mods, 'elementalWard'), p.elementalGuard + flatStat(mods, 'elementalWardRegen'));
    p.ammo = Math.min(p.maxAmmo, p.ammo + (p.maxAmmo > 0 ? 1 : 0));
  }
  c.tookUnblockedDamageLastTurn = false;

  for (const pile of [c.hand, c.drawPile, c.discardPile, c.exhaustPile]) {
    for (const k of pile) {
      k.cooldown = Math.max(0, k.cooldown - 1);
      k.triggeredThisTurn = false;
    }
  }
  tickPlayerDots(x);
  if (c.outcome !== 'ongoing') return;
  const regen = getStatus(p.statuses, 'regen');
  if (regen > 0) healPlayer(x, regen);
  if (c.companion && c.companion.respawnIn > 0 && --c.companion.respawnIn === 0) c.companion.hp = c.companion.maxHp;

  c.cardsPlayedThisTurn = 0;
  c.attacksPlayedThisTurn = 0;
  c.spellsPlayedThisTurn = 0;
  c.dodgeUsedThisTurn = false;
  c.swapUsedThisTurn = false;
  c.dodgeCooldown = Math.max(0, c.dodgeCooldown - 1);
  drawCards(x, Math.max(1, deriveStats(run, c.activeWeaponSet, mods).drawPerTurn - (c.turn === 1 ? flatStat(mods, 'firstTurnDrawLess') : 0)));
  fire(x, 'turn_start');
  drain(x);
}

function tickPlayerDots(x: Ctx): void {
  const p = x.c.player;
  const immune = hasFlag(modsOf(x), 'chaosInoculation');
  for (const d of [...p.dots]) {
    const type: DamageType = d.id === 'ignite' ? 'Fire' : d.id === 'bleed' ? 'Physical' : 'Chaos';
    const res = Math.min(75, Math.max(-50, p.resistances[type]));
    const amount = type === 'Physical' ? d.perTurn : type === 'Chaos' && immune ? 0 : floorSafe(d.perTurn * (1 - res / 100));
    if (amount > 0) applyToPlayer(x, amount, type === 'Chaos' ? amount : 0, 0, type, { dot: true });
    d.turns--;
    if (x.c.outcome === 'lost') return;
  }
  p.dots = p.dots.filter((d) => d.turns > 0);
}

export function endTurn(run: RunState, events: VisualEvent[]): boolean {
  const x = makeCtx(run, events);
  const { c } = x;
  if (c.outcome !== 'ongoing') return false;

  // --- Player turn end
  fire(x, 'turn_end');
  drain(x);
  const shocks = c.aftershocks;
  c.aftershocks = [];
  for (const a of shocks) {
    const target = findEnemy(x, a.targetId) ?? c.enemies[0];
    if (target) flatDamage(x, target, a.damage, a.damageType, { mitigated: false, stun: true });
    drain(x);
  }
  companionAttack(x);
  // Doom executions can chain through Contagion and Rupture the Soul.
  for (let doomed = nextDoomed(x); doomed; doomed = nextDoomed(x)) {
    x.events.push({ type: 'AILMENT_APPLIED', targetId: doomed.id, ailment: 'doom', triggered: true });
    x.run.stats.totalDamageDealt += doomed.hp;
    doomed.hp = 0;
    killEnemy(x, doomed, 0, doomed.locks.freeze, doomed.doom);
    drain(x);
  }
  if (finishIfOver(x)) return true;
  for (const k of c.hand) {
    if (k.afflictions.includes('volatile')) damagePlayerRaw(x, mitigatedSelfFire(x, 4));
    const burn = Cards.get(k.defId).handBurn;
    if (burn) loseHp(x, burn);
    if (c.outcome !== 'ongoing') return true;
  }
  const keep: CombatCard[] = [];
  for (const k of c.hand) {
    if (hasKeyword(k, 'Retain') || k.afflictions.includes('shackled')) {
      k.afflictions = k.afflictions.filter((a) => a !== 'shackled');
      keep.push(k);
    } else c.discardPile.push(k);
  }
  c.hand = keep;

  // --- Enemy turn
  const lingering = new Set(c.player.statuses.map((s) => s.id));
  for (const e of [...c.enemies]) {
    if (!c.enemies.includes(e)) continue;
    x.processed = 0; // each enemy's turn is its own action for the loop cap
    enemyTurn(x, e);
    drain(x);
    if (finishIfOver(x)) return true;
  }
  for (const s of c.player.statuses) if (s.turns > 0 && lingering.has(s.id)) s.turns--;
  c.player.statuses = c.player.statuses.filter((s) => s.turns !== 0);

  x.processed = 0;
  x.capped = false;
  beginPlayerTurn(x);
  finishIfOver(x);
  return true;
}

const nextDoomed = (x: Ctx): EnemyState | undefined => x.c.enemies.find((e) => e.doom > 0 && e.doom >= e.hp + e.guard + e.energyShield);

function finishIfOver(x: Ctx): boolean {
  if (x.c.outcome === 'ongoing' && x.run.hp <= 0) x.c.outcome = 'lost';
  if (x.c.outcome === 'ongoing' && x.c.enemies.length === 0) {
    x.c.outcome = 'won';
    if (x.c.player.maxEnergyShield > 0 && x.c.player.energyShield >= x.c.player.maxEnergyShield) progressQuest(x.run, 'full_es', x.events);
    fire(x, 'on_combat_win');
    drain(x);
  }
  return x.c.outcome !== 'ongoing';
}

/* ------------------------------------------------------------------ */
/* Enemies                                                             */
/* ------------------------------------------------------------------ */

export const currentMove = (e: EnemyState): EnemyMove => Enemies.get(e.defId).moves.find((m) => m.id === e.intentId)!;

/** Picks the next move from the active phase's sequence; entering a new phase restarts the pattern. */
export function rollIntent(e: EnemyState, events: VisualEvent[]): void {
  const def = Enemies.get(e.defId);
  const pct = (e.hp / e.maxHp) * 100;
  let phase = 0;
  def.phases.forEach((ph, i) => {
    if (pct <= ph.belowHpPct) phase = i;
  });
  if (phase > e.phaseIndex) {
    e.phaseIndex = phase;
    e.moveCursor = 0;
    events.push({ type: 'ENEMY_PHASE', enemyId: e.id, name: def.phases[phase].name });
  }
  const seq = def.phases[e.phaseIndex].sequence;
  e.intentId = seq[e.moveCursor % seq.length];
  e.moveCursor++;
}

function enemyTurn(x: Ctx, e: EnemyState): void {
  e.guard = 0;
  if (e.tier !== 'standard') e.guard += waystoneValue(x.run, 'eliteBossGuard');
  if (e.rareMods.includes('rm_soul_eater')) addStatus(e.statuses, 'might', 1, -1);
  tickEnemyDots(x, e);
  if (e.hp <= 0) return;

  const immune: LockId[] = (['stun', 'freeze', 'electrocute'] as const).filter((l) => e.immunity[l] > 0);
  const locked = (['stun', 'freeze', 'electrocute'] as const).filter((l) => e.locks[l]);
  if (locked.length > 0) {
    for (const l of locked) {
      e.locks[l] = false;
      e.immunity[l] = 1;
    }
  } else {
    const move = currentMove(e);
    executeMove(x, e, move);
    if (e.hp > 0 && x.c.outcome === 'ongoing' && e.rareMods.includes('rm_hasted') && x.c.turn % 3 === 0) executeMove(x, e, move);
  }
  for (const l of immune) if (!locked.includes(l)) e.immunity[l]--;
  for (const s of e.statuses) if (s.turns > 0) s.turns--;
  e.statuses = e.statuses.filter((s) => s.turns !== 0);
  e.implodedThisTurn = false;
  if (e.hp > 0) {
    // A locked enemy keeps its telegraphed intent for the next turn.
    if (locked.length === 0) rollIntent(e, x.events);
  }
}

function tickEnemyDots(x: Ctx, e: EnemyState): void {
  for (const d of [...e.dots]) {
    d.turns--;
    const type: DamageType = d.id === 'ignite' ? 'Fire' : d.id === 'bleed' ? 'Physical' : 'Chaos';
    const res = Math.min(75, Math.max(-50, e.resistances[type]));
    const amount = Math.max(1, floorSafe(d.perTurn * (type === 'Physical' ? 1 : 1 - res / 100)));
    // Damage over time ignores Armor and Guard.
    const esLost = Math.min(e.energyShield, amount);
    e.energyShield -= esLost;
    const hpLost = Math.min(e.hp, amount - esLost);
    e.hp -= hpLost;
    x.run.stats.totalDamageDealt += esLost + hpLost;
    x.events.push({ type: 'DAMAGE_DEALT', targetId: e.id, amount, damageType: type, crit: false, blocked: 0 });
    if (e.hp <= 0) {
      killEnemy(x, e, amount - esLost - hpLost, e.locks.freeze, e.doom);
      return;
    }
  }
  e.dots = e.dots.filter((d) => d.turns > 0);
}

function executeMove(x: Ctx, e: EnemyState, move: EnemyMove): void {
  x.events.push({ type: 'ENEMY_ACTION', enemyId: e.id, kind: move.kind, name: move.name });
  if (move.guard) e.guard += move.guard;
  if (move.guardAll) for (const o of x.c.enemies) o.guard += move.guardAll;
  if (move.heal) e.hp = Math.min(e.maxHp, e.hp + move.heal);
  if (move.evasion) e.evasion += move.evasion;
  if (move.selfStatus) addStatus(e.statuses, move.selfStatus.id, move.selfStatus.value, move.selfStatus.turns);
  const landed = move.damage !== undefined ? enemyAttack(x, e, move) : true;
  if (x.c.outcome === 'lost') return;
  if (landed && move.playerStatus) addStatus(x.c.player.statuses, move.playerStatus.id, move.playerStatus.value, move.playerStatus.turns);
  if (landed && move.playerDot && !(move.playerDot.id === 'poison' && hasFlag(modsOf(x), 'chaosInoculation'))) {
    x.c.player.dots.push({ ...move.playerDot });
    x.events.push({ type: 'AILMENT_APPLIED', targetId: PLAYER_ID, ailment: move.playerDot.id, triggered: false });
  }
  if (move.affliction) afflictCards(x, move.affliction.id, move.affliction.count);
}

/** Returns false when the whole attack was evaded. */
function enemyAttack(x: Ctx, e: EnemyState, move: EnemyMove): boolean {
  const p = x.c.player;
  const mods = modsOf(x);
  const hit = computeEnemyHit(x.run, e, move, mods);
  let mult = 1;
  let evaded = false;
  if (p.evasionCharges > 0) {
    p.evasionCharges--;
    evaded = true;
    x.events.push({ type: 'EVADED', targetId: PLAYER_ID });
    fire(x, 'on_evade', e.id);
    if (evasionOutcome(move, mods) === 'negated') {
      drain(x);
      return false;
    }
    mult = 0.5;
  }
  const scale = (v: number): number => Math.floor(v * mult);
  const isSlam = move.kind === 'slam_aoe';
  let hpLost = 0;
  if (isSlam && x.c.companion && !x.c.companion.interceptsHits) damageCompanion(x, scale(hit.perHit));
  for (let h = 0; h < hit.hits && x.c.outcome === 'ongoing'; h++) {
    hpLost += applyToPlayer(x, scale(hit.perHit), scale(hit.chaosPart), scale(hit.elementalPart), hit.damageType, { allowCompanion: !isSlam || x.c.companion?.interceptsHits === true }).hpLost;
  }
  if (x.c.outcome === 'lost') return true;
  if (isSlam && !evaded && hpLost > 0) addStatus(p.statuses, 'staggered', 1, 1);
  if (hpLost > 0 && e.rareMods.includes('rm_vampiric')) e.hp = Math.min(e.maxHp, e.hp + Math.floor(hpLost / 2));
  if (hpLost > 0 && e.rareMods.includes('rm_mana_siphoner')) afflictCards(x, 'mana_siphoned', 1);
  const thorns = getStatus(p.statuses, 'thorns') + flatStat(mods, 'thorns');
  if (thorns > 0 && x.c.enemies.includes(e)) flatDamage(x, e, thorns, 'Physical');
  return true;
}

/** Afflicts cards about to be drawn first so the player meets the penalty promptly. */
function afflictCards(x: Ctx, id: AfflictionId, count: number): void {
  const total = count + waystoneValue(x.run, 'extraAffliction');
  const eligible = (k: CombatCard): boolean => isCraftable(k) && !k.afflictions.includes(id);
  const soon = x.c.drawPile.slice(0, 8).filter(eligible);
  const later = [...x.c.discardPile, ...x.c.hand, ...x.c.drawPile.slice(8)].filter(eligible);
  const picks = [...shuffle(x.rand, soon), ...shuffle(x.rand, later)].slice(0, total);
  for (const k of picks) {
    k.afflictions.push(id);
    x.events.push({ type: 'AFFLICTION_APPLIED', cardInstanceId: k.instanceId, afflictionName: AFFLICTIONS[id].name });
  }
}

/* ------------------------------------------------------------------ */
/* Quests                                                              */
/* ------------------------------------------------------------------ */

/** Advances every matching Quest Card in the permanent deck. Completion is resolved between combats. */
export function progressQuest(run: RunState, objective: QuestObjective, events: VisualEvent[], amount = 1): void {
  for (const card of run.deck) {
    const quest = Cards.get(card.defId).quest;
    if (!quest || quest.objective !== objective) continue;
    const before = card.questProgress ?? 0;
    if (before >= quest.required) continue;
    card.questProgress = Math.min(quest.required, before + amount);
    if (card.questProgress >= quest.required) events.push({ type: 'QUEST_COMPLETE', name: Cards.get(card.defId).name });
  }
}
