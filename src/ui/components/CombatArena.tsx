import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { synth } from '../../audio/synth';
import { Cards, Enemies, RareMods, Spirits } from '../../content';
import { CLASSES } from '../../content/classes';
import { getCardCost, whyUnplayable } from '../../engine/cards';
import { AFFLICTIONS, COMPANION_ID, companionDamage, currentMove, dodgeCost, PLAYER_ID, whyCannotDodge } from '../../engine/combat';
import { previewCardResolution, previewEnemyIntent, type CardPreview, type EnemyDelta } from '../../engine/damage';
import { AILMENT_INFO, effectText, enemyMoveText, STATUS_INFO } from '../../engine/describe';
import { flaskUse } from '../../engine/run';
import type { CombatCard, DotInstance, EnemyState, RunState, StatusInstance, Tag } from '../../engine/types';
import { backdropUrl } from '../art/backdrop';
import { companionSprite } from '../art/entitySprites';
import { AILMENT_COLOR, DAMAGE_COLOR, VfxEngine, type Point } from '../vfx/vfxEngine';
import { onVisualEvent, useGame } from '../store';
import { CARD_H, CARD_W, CardDetails, CardView } from './CardView';
import { Icon, IntentIcon } from './icons';
import { Bar, Btn, hideTip, Tip, TipText } from './kit';
import { biomeKey } from './shared';
import { clearSprites, playSprite, Sprite } from './Sprite';

let clearSelection: (() => boolean) | null = null;
/** Lets Escape drop the selected card before it opens Settings. */
export const cancelCardSelection = (): boolean => clearSelection?.() ?? false;

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function StatusChips({ statuses, dots }: { statuses: StatusInstance[]; dots: DotInstance[] }) {
  const byDot = (['ignite', 'bleed', 'poison'] as const).map((id) => ({ id, list: dots.filter((d) => d.id === id) })).filter((d) => d.list.length > 0);
  return (
    <>
      {statuses.map((s) => {
        const info = STATUS_INFO[s.id];
        const n = s.id === 'weak' || s.id === 'vulnerable' || s.id === 'steadfast' || s.id === 'staggered' ? (s.turns > 0 ? s.turns : '') : s.value;
        return <Tip key={`${s.id}${s.turns}`} content={<TipText title={info.name} color={info.good ? '#8fdc98' : '#ff958a'}>{info.text(s.value)}{s.turns > 0 && ` ${s.turns} turn${s.turns > 1 ? 's' : ''} left.`}</TipText>}><span className="chip num" style={{ color: info.good ? '#9fe3a6' : '#ffa79d' }}>{info.name} {n}</span></Tip>;
      })}
      {byDot.map(({ id, list }) => {
        const per = list.reduce((a, d) => a + d.perTurn, 0);
        return <Tip key={id} content={<TipText title={AILMENT_INFO[id].name} color={AILMENT_COLOR[id]}>{AILMENT_INFO[id].text} {per} per turn, up to {Math.max(...list.map((d) => d.turns))} turns.</TipText>}><span className="chip num" style={{ color: AILMENT_COLOR[id] }}>{AILMENT_INFO[id].name} {per}</span></Tip>;
      })}
    </>
  );
}

const LOCKS = [['stun', 'Stun', 'stunBuildup', 'stunAfter'], ['freeze', 'Freeze', 'freezeBuildup', 'freezeAfter'], ['electrocute', 'Shock', 'electrocuteBuildup', 'electrocuteAfter']] as const;

function EnemyPanel({ run, enemy, delta, crit, targetable, hot, size, onPick, onHover }: { run: RunState; enemy: EnemyState; delta?: EnemyDelta; crit?: EnemyDelta; targetable: boolean; hot: boolean; size: number; onPick: () => void; onHover: (on: boolean) => void }) {
  const def = Enemies.get(enemy.defId);
  const move = currentMove(enemy);
  const intent = previewEnemyIntent(run, enemy, move);
  const locked = enemy.locks.stun || enemy.locks.freeze || enemy.locks.electrocute;
  const dead = enemy.hp <= 0;
  const phase = def.phases[enemy.phaseIndex];
  const wide = enemy.tier === 'boss' ? 300 : enemy.tier === 'elite' ? 215 : 172;
  return (
    <div className="relative flex min-w-0 flex-col items-center justify-end" style={{ width: wide, zIndex: hot ? 5 : 1 }}>
      {!dead && (
        <Tip as="div" className="z-10 mb-1 flex" content={locked ? <TipText title="Locked down">This enemy skips its next action, then resists the same effect for a turn.</TipText> : <TipText title={move.name}>{intent && <span className="num font-bold">{intent.hits > 1 && intent.acts === 1 ? `${intent.perHit} x ${intent.hits} = ${intent.total}` : intent.total} {intent.damageType} damage to you{intent.acts > 1 ? ', acting twice' : ''}{intent.evaded !== 'none' ? ` (${intent.evaded} by Evasion)` : ''}. </span>}{enemyMoveText({ ...move, damage: undefined }) || (!intent && 'Biding its time.')}</TipText>}>
          <div tabIndex={0} data-intent={move.kind} className={`flex items-center gap-1.5 rounded border px-2 py-1 ${locked ? 'border-veil bg-[#122430] text-[#bfe8ff]' : intent ? 'border-[#a34a3c] bg-[#2b1210] text-[#ffc0b0]' : 'border-seam bg-crypt text-bone'}`}>
            {locked ? <span className="text-[12px] font-bold">Skips turn</span> : <><IntentIcon kind={move.kind} />{intent && <span className="num text-[16px] font-bold">{intent.hits > 1 && intent.acts === 1 && intent.total > 0 ? `${intent.perHit}x${intent.hits}` : intent.total}</span>}{!intent && <span className="text-[12px] font-semibold">{move.name}</span>}</>}
          </div>
        </Tip>
      )}
      <button type="button" data-enemy-id={enemy.id} data-entity={enemy.id} disabled={dead} aria-label={`${enemy.name}, ${enemy.hp} of ${enemy.maxHp} HP`} onClick={onPick} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
        className={`relative flex items-end justify-center rounded-lg ${targetable ? 'cursor-crosshair' : 'cursor-default'}`} style={{ width: wide, height: size * (enemy.tier === 'boss' ? 1.3 : enemy.tier === 'elite' ? 1.05 : 0.84) }}>
        {targetable && <span className={`absolute bottom-[8%] left-1/2 h-[26px] w-[78%] -translate-x-1/2 rounded-[50%] border-2 ${hot ? 'border-[#ffe2a3] shadow-[0_0_22px_#d0a448]' : 'anim-pulse border-gold/60'}`} />}
        <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2"><Sprite id={enemy.id} seedId={enemy.defId} spec={def.sprite} size={size} flip pose={{ frozen: enemy.locks.freeze, stunned: enemy.locks.stun, electrocuted: enemy.locks.electrocute, rareElite: enemy.tier === 'elite' }} /></span>
      </button>
      {dead && <div className="-mt-2 h-[96px]" />}
      {!dead && (
        <div className="z-10 -mt-2 flex h-[96px] w-full flex-col gap-[3px] [&>*]:flex-none" style={{ maxWidth: enemy.tier === 'boss' ? 280 : 168 }}>
          <div className="truncate text-center font-display text-[12.5px] font-bold leading-tight" style={{ color: enemy.tier === 'boss' ? '#ff9a86' : enemy.tier === 'elite' ? '#f0cc6a' : '#e4dac6', textShadow: '0 1px 4px #000' }}>{enemy.name}</div>
          {(enemy.rareMods.length > 0 || def.phases.length > 1) && (
            <div className="flex flex-wrap justify-center gap-1">
              {def.phases.length > 1 && <span className="chip !text-[10px] text-ash">{phase.name}</span>}
              {enemy.rareMods.map((id) => <Tip key={id} content={<TipText title={RareMods.get(id).name}>{RareMods.get(id).description}</TipText>}><span className="chip !text-[10px] text-[#f0cc6a]">{RareMods.get(id).name}</span></Tip>)}
            </div>
          )}
          <div className="relative">
            <Bar title={`${enemy.name} health`} value={enemy.hp} after={delta?.hpAfter} max={enemy.maxHp} height={17} color="linear-gradient(180deg,#cf4a42,#7e1d1c)" label={delta && delta.hpAfter !== enemy.hp ? `${enemy.hp} → ${delta.kills ? 0 : delta.hpAfter}` : `${enemy.hp} / ${enemy.maxHp}`} />
            {(delta?.doomAfter ?? enemy.doom) > 0 && <span aria-hidden="true" className="absolute inset-y-0 left-0 border-r-2 border-[#d6b3ff] bg-doom/35" style={{ width: `${Math.min(100, ((delta?.doomAfter ?? enemy.doom) / enemy.maxHp) * 100)}%` }} />}
          </div>
          {enemy.maxEnergyShield > 0 && enemy.energyShield > 0 && <Bar title="Energy Shield" value={enemy.energyShield} after={delta?.esAfter} max={enemy.maxEnergyShield} height={11} color="linear-gradient(180deg,#76bde8,#2b5f86)" label={enemy.energyShield} />}
          <div className="grid grid-cols-3 gap-1">
            {LOCKS.map(([lock, label, now, after]) => {
              const cur = enemy.locks[lock] ? 100 : enemy[now];
              const next = delta && !enemy.locks[lock] ? delta[after] : cur;
              const immune = enemy.immunity[lock] > 0 && !enemy.locks[lock];
              return (
                <Tip key={lock} as="div" className="block" content={<TipText title={`${AILMENT_INFO[lock].name} Buildup`} color={AILMENT_COLOR[lock]}>{immune ? 'Resisting this effect for now.' : AILMENT_INFO[lock].text}</TipText>}>
                  <Bar title={`${label} buildup`} value={cur} after={next} max={100} height={8} color={AILMENT_COLOR[lock]} ghost="#fff" />
                  <div className="num text-center text-[9.5px] font-bold leading-[12px]" style={{ color: next >= 100 ? '#fff' : immune ? '#857d78' : AILMENT_COLOR[lock], textShadow: '0 0 3px #000, 0 1px 2px #000' }}>{immune ? 'Immune' : `${label} ${Math.min(100, Math.floor(next))}`}</div>
                </Tip>
              );
            })}
          </div>
          <div className="flex min-h-[20px] flex-wrap justify-center gap-1">
            {enemy.guard > 0 && <Tip content={<TipText title="Guard">Absorbs damage before Energy Shield and HP. Resets on its turn.</TipText>}><span className="chip num text-guard"><Icon name="shield" size={11} />{delta && delta.guardAfter !== enemy.guard ? `${enemy.guard}→${delta.guardAfter}` : enemy.guard}</span></Tip>}
            {enemy.armor !== 0 && <Tip content={<TipText title={enemy.armor < 0 ? 'Broken Armor' : 'Armor'}>{enemy.armor < 0 ? 'Takes more Physical damage.' : 'Reduces Physical damage, small hits most of all.'}</TipText>}><span className="chip num" style={{ color: enemy.armor < 0 ? '#ff958a' : '#cfc8bb' }}>Armor {enemy.armor}</span></Tip>}
            {enemy.evasion > 0 && <span className="chip num text-moss">Evade {enemy.evasion}</span>}
            {(delta?.doomAfter ?? enemy.doom) > 0 && <Tip content={<TipText title="Doom" color="#c88aff">{AILMENT_INFO.doom.text}</TipText>}><span className="chip num text-doom">Doom {delta?.doomAfter ?? enemy.doom}</span></Tip>}
            <StatusChips statuses={enemy.statuses} dots={enemy.dots} />
          </div>
          {delta && (delta.damage > 0 || delta.kills) && <div data-preview className="num absolute -top-[2px] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded border border-gold bg-black/90 px-2 py-[1px] text-[13px] font-bold text-[#ffe2a3]" style={{ top: 34 }}>{delta.kills ? 'Lethal' : `${delta.damage} damage`}{crit && crit.damage > delta.damage && <span className="text-[11px] text-ash"> ({crit.damage} crit)</span>}</div>}
        </div>
      )}
    </div>
  );
}

function FlaskButton({ run, slot, hotkey, busy }: { run: RunState; slot: 'life_flask' | 'utility_flask'; hotkey: string; busy: boolean }) {
  const dispatch = useGame((s) => s.dispatch);
  const item = run.equipment[slot];
  const use = flaskUse(run, slot);
  if (!item || !use) return null;
  const charges = item.charges ?? 0;
  const max = item.maxCharges ?? 1;
  const life = slot === 'life_flask';
  return (
    <Tip content={<TipText title={item.name}>{use.effects.map(effectText).join('. ')}. <span className="num">Uses {use.cost} of {charges} charges.</span> Kills refill it.</TipText>}>
      <button type="button" aria-label={`${item.name} (${hotkey})`} aria-keyshortcuts={hotkey} disabled={charges < use.cost || busy} onClick={() => dispatch({ type: 'USE_FLASK', slot })} className="group relative h-[52px] w-[36px] overflow-hidden rounded-b-[14px] rounded-t-[5px] border-2 border-[#5a5165] bg-[#0c0a10] disabled:opacity-60">
        <span className="absolute inset-x-0 bottom-0 transition-[height] duration-300" style={{ height: `${(charges / max) * 100}%`, background: life ? 'linear-gradient(180deg,#ff6a5a,#7a1218)' : 'linear-gradient(180deg,#a8c4d8,#3c566a)' }} />
        <span className="absolute inset-x-0 border-t border-dashed border-white/70" style={{ bottom: `${(use.cost / max) * 100}%` }} />
        <span className="num absolute inset-x-0 top-[2px] text-[11px] font-bold text-white" style={{ textShadow: '0 1px 2px #000' }}>{hotkey}</span>
        <span className="num absolute inset-x-0 bottom-[2px] text-[11px] font-bold text-white" style={{ textShadow: '0 1px 2px #000' }}>{charges}</span>
      </button>
    </Tip>
  );
}

/* ------------------------------------------------------------------ */
/* Arena                                                               */
/* ------------------------------------------------------------------ */

interface Drag { id: string; x: number; y: number; startX: number; startY: number; moved: boolean }

export function CombatArena({ run }: { run: RunState }) {
  const c = run.combat!;
  const dispatch = useGame((s) => s.dispatch);
  const playing = useGame((s) => s.playing);
  const modal = useGame((s) => s.modal);
  const speed = useGame((s) => s.speed);
  const real = useGame((s) => s.run);
  const arena = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<VfxEngine | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hoverCard, setHoverCard] = useState<string | null>(null);
  const [hoverEnemy, setHoverEnemy] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [box, setBox] = useState({ w: 1280, h: 666 });
  const cls = CLASSES[run.classId];
  const p = c.player;
  const spriteSize = Math.max(170, Math.min(400, box.h * 0.36));
  const alive = c.enemies.filter((e) => e.hp > 0);
  const live = real?.combat ? real : null;

  /* ---- VFX canvas ---- */
  useEffect(() => {
    const el = arena.current;
    if (!canvas.current || !el) return;
    const vfx = new VfxEngine(canvas.current, (x, y) => { if (scene.current) scene.current.style.transform = x || y ? `translate(${x}px, ${y}px)` : ''; });
    vfx.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    engine.current = vfx;
    const fit = (): void => {
      vfx.resize(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1));
      setBox({ w: el.clientWidth, h: el.clientHeight });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    clearSprites();
    return () => { ro.disconnect(); vfx.dispose(); engine.current = null; };
  }, []);
  useEffect(() => { if (engine.current) engine.current.speed = speed === 2 ? 1.6 : 1; }, [speed]);

  /* ---- events to animation ---- */
  useEffect(() => {
    let tags: Tag[] = [];
    let actor = PLAYER_ID;
    const stack = new Map<string, { n: number; at: number }>();
    let slam = false;
    let bannerTimer: ReturnType<typeof setTimeout> | undefined;
    const at = (id: string): Point => {
      const root = arena.current?.getBoundingClientRect();
      const r = arena.current?.querySelector(`[data-entity="${CSS.escape(id)}"]`)?.getBoundingClientRect();
      return root && r ? { x: r.left - root.left + r.width / 2, y: r.top - root.top + r.height * 0.52 } : { x: 300, y: 300 };
    };
    const off = onVisualEvent((e) => {
      const vfx = engine.current;
      if (!vfx) return;
      // Numbers that land together fan out instead of covering each other.
      const above = (id: string): Point => {
        const now = performance.now();
        const last = stack.get(id);
        const n = last && now - last.at < 260 ? last.n + 1 : 0;
        stack.set(id, { n, at: now });
        const q = at(id);
        return { x: q.x + [0, 46, -46, 78, -78][n % 5], y: q.y - 46 - Math.floor(n / 5) * 26 - (n % 5 > 2 ? 12 : 0) };
      };
      switch (e.type) {
        case 'CARD_PLAYED': tags = e.tags; actor = PLAYER_ID; slam = e.tags.includes('Slam'); if (e.tags.includes('Attack') || e.tags.includes('Spell')) playSprite(PLAYER_ID, 'attack'); break;
        case 'COMPANION_ACTION': actor = COMPANION_ID; tags = []; slam = false; playSprite(COMPANION_ID, 'attack'); break;
        case 'ENEMY_ACTION':
          actor = e.enemyId; tags = []; slam = e.kind === 'slam_aoe';
          if (e.kind === 'attack' || e.kind === 'multi_attack' || slam) playSprite(e.enemyId, 'attack');
          else vfx.text(above(e.enemyId), e.name, { small: true, color: '#e4dac6' });
          break;
        case 'DAMAGE_DEALT': {
          const pt = at(e.targetId);
          if (e.amount > 0) {
            playSprite(e.targetId, 'hit');
            vfx.hit(e.damageType, at(actor), pt, { melee: tags.includes('Melee'), slam, crit: e.crit });
            vfx.text(above(e.targetId), String(e.amount), { crit: e.crit, color: e.targetId === PLAYER_ID ? '#ff8a7a' : DAMAGE_COLOR[e.damageType] });
          } else if (e.blocked > 0) vfx.text(above(e.targetId), 'Blocked', { small: true, color: '#cdd2dc' });
          slam = false;
          break;
        }
        case 'AILMENT_APPLIED':
          if (!e.triggered) break;
          if (e.ailment === 'freeze') vfx.shatter(at(e.targetId));
          if (e.ailment === 'electrocute') vfx.lightning(at(actor), at(e.targetId));
          if (e.ailment === 'stun') vfx.shake(100);
          if (e.ailment === 'doom') vfx.doomExecute(at(e.targetId));
          vfx.text({ x: at(e.targetId).x, y: at(e.targetId).y - 84 }, { stun: 'Heavy Stun', freeze: 'Frozen', electrocute: 'Electrocuted', doom: 'Doomed', ignite: '', bleed: '', poison: '' }[e.ailment], { color: AILMENT_COLOR[e.ailment], small: true });
          break;
        case 'ENEMY_DIED': playSprite(e.enemyId, 'death'); vfx.ash(at(e.enemyId)); if (e.explosionType) vfx.chaos(at(e.enemyId)); break;
        case 'HEALED': vfx.text(above(e.targetId), `+${e.amount}`, { color: '#8fdc98', small: true }); break;
        case 'GUARD_GAINED': vfx.text(above(e.targetId), `+${e.amount} Guard`, { color: '#cdd2dc', small: true }); break;
        case 'EVADED': vfx.text(above(e.targetId), 'Evaded', { color: '#8fe0b0', small: true }); break;
        case 'AFFLICTION_APPLIED': vfx.text({ x: box.w / 2 + (Math.random() - 0.5) * 240, y: box.h - 230 }, e.afflictionName, { color: '#d9b0ff', small: true }); break;
        case 'ENEMY_PHASE': setBanner(e.name); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => setBanner(null), 1500); break;
        case 'QUEST_COMPLETE': useGame.getState().toast(`Quest complete: ${e.name}`); break;
        case 'LOOP_CAP_REACHED': useGame.getState().toast('Trigger chain stopped after 50 effects.'); break;
        default: break;
      }
    });
    return () => { off(); clearTimeout(bannerTimer); };
  }, [box.w, box.h]);

  /* ---- selection, previews and play ---- */
  const cardOf = useCallback((id: string | null): CombatCard | undefined => (id ? live?.combat?.hand.find((k) => k.instanceId === id) : undefined), [live]);
  const activeId = drag?.moved ? drag.id : (selected ?? hoverCard);
  const activeCard = cardOf(activeId);
  const needsTarget = activeCard ? Cards.get(activeCard.defId).targeting === 'enemy' : false;
  const previews = useMemo(() => {
    const out = new Map<string, { d: EnemyDelta; crit?: EnemyDelta }>();
    if (!live?.combat || !activeCard || playing) return { map: out, first: null as CardPreview | null };
    let first: CardPreview | null = null;
    // Single-target cards preview on each enemy as if it were the target, until one is hovered.
    const list = needsTarget ? live.combat.enemies.filter((e) => !hoverEnemy || e.id === hoverEnemy) : live.combat.enemies.slice(0, 1);
    for (const e of list) {
      const pv = previewCardResolution(live, activeCard, needsTarget ? e.id : undefined);
      first ??= pv;
      for (const [id, d] of Object.entries(pv.enemies)) if (!needsTarget || id === e.id || hoverEnemy) out.set(id, { d, crit: pv.critChance > 0 ? pv.critEnemies[id] : undefined });
    }
    return { map: out, first };
  }, [live, activeCard, needsTarget, hoverEnemy, playing]);

  const play = useCallback((id: string, target?: string): boolean => {
    const { run: now, toast } = useGame.getState();
    const card = now?.combat?.hand.find((k) => k.instanceId === id);
    if (!now || !card) return false;
    const why = whyUnplayable(now, card);
    if (why) { toast(why); return false; }
    const targeted = Cards.get(card.defId).targeting === 'enemy';
    const foes = now.combat!.enemies;
    const enemy = targeted ? (target ?? (foes.length === 1 ? foes[0].id : undefined)) : undefined;
    if (targeted && !enemy) { setSelected(id); return false; }
    setSelected(null);
    setHoverCard(null);
    hideTip();
    return dispatch({ type: 'PLAY_CARD', instanceId: id, ...(enemy ? { targetEnemyId: enemy } : {}) });
  }, [dispatch]);
  const pickCard = useCallback((id: string): void => {
    if (selected === id) setSelected(null);
    else play(id);
  }, [play, selected]);
  const endTurn = useCallback((): void => { setSelected(null); dispatch({ type: 'END_TURN' }); }, [dispatch]);

  useEffect(() => { clearSelection = () => { if (!selected) return false; setSelected(null); return true; }; return () => { clearSelection = null; }; }, [selected]);
  useEffect(() => { if (selected && !cardOf(selected)) setSelected(null); }, [selected, cardOf]);

  useEffect(() => {
    if (modal) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      const hand = useGame.getState().run?.combat?.hand ?? [];
      if (/^[1-9]$/.test(k)) {
        const card = hand[Number(k) - 1];
        if (card) pickCard(card.instanceId);
      } else if (k === 'e') endTurn();
      else if (k === 'r') dispatch({ type: 'DODGE_ROLL' });
      else if (k === 'tab') dispatch({ type: 'SWAP_WEAPON_SET' });
      else if (k === 'q') dispatch({ type: 'USE_FLASK', slot: 'life_flask' });
      else if (k === 'w') dispatch({ type: 'USE_FLASK', slot: 'utility_flask' });
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [modal, pickCard, endTurn, dispatch]);

  /* ---- drag to play ---- */
  const local = (e: { clientX: number; clientY: number }): Point => { const r = arena.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onDown = (e: RPointerEvent, id: string): void => {
    if (e.button !== 0) return;
    const q = local(e);
    setDrag({ id, x: q.x, y: q.y, startX: q.x, startY: q.y, moved: false });
    hideTip();
  };
  const onMove = (e: RPointerEvent): void => {
    const q = local(e);
    if (selected) setPointer(q);
    if (!drag) return;
    const moved = drag.moved || Math.hypot(q.x - drag.startX, q.y - drag.startY) > 9;
    setDrag({ ...drag, x: q.x, y: q.y, moved });
    if (moved) setHoverEnemy(document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-enemy-id]')?.dataset.enemyId ?? null);
  };
  const suppressClick = useRef(false);
  const onUp = (e: RPointerEvent): void => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
    const card = cardOf(d.id);
    if (!card) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-enemy-id]')?.dataset.enemyId;
    if (Cards.get(card.defId).targeting === 'enemy') { if (over) play(d.id, over); } else if (local(e).y < box.h - CARD_H * 0.95) play(d.id);
    setHoverEnemy(null);
  };

  const hand = c.hand;
  const spread = Math.min(CARD_W - 26, (box.w - 560 - CARD_W) / Math.max(1, hand.length - 1));
  const fan = Math.min(5, 30 / Math.max(1, hand.length));
  const dodge = live ? whyCannotDodge(live) : 'Wait';
  const set = c.activeWeaponSet;
  const comp = c.companion;
  const arrowFrom = selected && needsTarget ? { x: box.w / 2 + (hand.findIndex((k) => k.instanceId === selected) - (hand.length - 1) / 2) * spread, y: box.h - CARD_H + 10 } : null;
  const enemySize = spriteSize * (alive.length >= 4 ? 0.88 : 1);

  return (
    <div ref={arena} data-arena className="absolute inset-0 overflow-clip bg-pit" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
      <div ref={scene} className="absolute inset-0">
        <div className="absolute -inset-3 bg-cover bg-bottom" style={{ backgroundImage: `url(${backdropUrl(biomeKey(run))})` }} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

        {/* Player zone */}
        <section aria-label="You" className="absolute left-[4%] flex items-end" style={{ bottom: CARD_H - 42 }}>
          <div className="flex w-[210px] flex-col items-center">
            <div data-entity={PLAYER_ID} className="relative flex w-[190px] items-end justify-center" style={{ height: spriteSize * 0.94 }}>
              <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2"><Sprite id={PLAYER_ID} seedId={run.classId} spec={cls.sprite} size={spriteSize * 1.08} /></span>
            </div>
            <div className="z-10 -mt-2 flex h-[86px] w-[196px] flex-col gap-[3px] [&>*]:flex-none">
              <Bar title="Your health" value={run.hp} max={run.maxHp} height={18} color="linear-gradient(180deg,#cf4a42,#7e1d1c)" label={`${run.hp} / ${run.maxHp}`} />
              {p.maxEnergyShield > 0 && <Bar title="Your Energy Shield" value={p.energyShield} max={p.maxEnergyShield} height={13} color="linear-gradient(180deg,#76bde8,#2b5f86)" label={`${p.energyShield} / ${p.maxEnergyShield}`} />}
              <div className="flex min-h-[20px] flex-wrap justify-center gap-1">
                {(p.guard > 0 || (previews.first?.guard ?? 0) > 0) && <Tip content={<TipText title="Guard">Absorbs damage before your Energy Shield and HP. Falls off at the start of your turn. Chaos damage slips past it.</TipText>}><span className="chip num !text-[13px] text-white" data-guard><Icon name="shield" size={13} />{p.guard}{(previews.first?.guard ?? 0) > 0 && <span className="text-[#8fdc98]">+{previews.first!.guard}</span>}</span></Tip>}
                {p.elementalGuard > 0 && <Tip content={<TipText title="Elemental Guard">Absorbs Fire, Cold and Lightning damage first.</TipText>}><span className="chip num text-[#c5b0ff]">Ward {p.elementalGuard}</span></Tip>}
                {p.armor > 0 && <Tip content={<TipText title="Armor">Reduces Physical damage, small hits most of all.</TipText>}><span className="chip num text-[#cfc8bb]">Armor {p.armor}</span></Tip>}
                {p.evasionCharges > 0 && <Tip content={<TipText title="Evasion Charge">Negates the next single hit, or halves a multi-hit or Slam.</TipText>}><span className="chip num text-moss">Evade {p.evasionCharges}</span></Tip>}
                <StatusChips statuses={p.statuses} dots={p.dots} />
              </div>
              <div className="flex flex-wrap justify-center gap-1">{run.spiritCards.filter((s) => s.active).map((s) => <Tip key={s.defId} content={<TipText title={Spirits.get(s.defId).name} color="#b98af0">{Spirits.get(s.defId).description}</TipText>}><span className="grid size-[20px] place-items-center rounded-full border border-doom/70 bg-[#1e1430] font-display text-[10px] font-bold text-doom" tabIndex={0} aria-label={Spirits.get(s.defId).name}>{Spirits.get(s.defId).name[0]}</span></Tip>)}</div>
            </div>
          </div>
          {comp && (
            <div className="ml-1 flex w-[112px] flex-col items-center" style={{ opacity: comp.respawnIn > 0 ? 0.45 : 1 }}>
              <div data-entity={COMPANION_ID} className="relative flex w-full justify-center" style={{ height: spriteSize * 0.72 }}><span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2">{comp.respawnIn === 0 && <Sprite id={COMPANION_ID} seedId={comp.sprite} spec={companionSprite(comp.sprite)} size={spriteSize * 0.95} />}</span></div>
              <Tip as="div" className="z-10 -mt-1 flex w-full flex-col items-center gap-[3px]" content={<TipText title={comp.name}>{comp.respawnIn > 0 ? `Returns in ${comp.respawnIn} turns.` : `Attacks a random enemy for ${companionDamage(run)}${comp.hits > 1 ? ` x ${comp.hits}` : ''} at the end of your turn.`}{comp.interceptsHits && ' Intercepts hits aimed at you.'}</TipText>}>
                <Bar title={`${comp.name} health`} value={comp.hp} max={comp.maxHp} height={13} color="linear-gradient(180deg,#8fb06a,#3c5a2a)" label={comp.respawnIn > 0 ? 'Down' : `${comp.hp} / ${comp.maxHp}`} />
                {comp.respawnIn === 0 && <span className="chip num text-[#ffcf9a]"><IntentIcon kind="attack" size={12} />{companionDamage(run)}{comp.hits > 1 ? `x${comp.hits}` : ''}</span>}
              </Tip>
            </div>
          )}
        </section>

        {/* Enemy zone */}
        <section aria-label="Enemies" className="absolute left-[40%] right-[1%] flex items-end justify-center gap-3" style={{ bottom: CARD_H - 30 }}>
          {c.enemies.map((e) => {
            const pv = previews.map.get(e.id);
            return <EnemyPanel key={e.id} run={run} enemy={e} delta={pv?.d} crit={pv?.crit} size={enemySize} targetable={!!activeCard && (needsTarget || Cards.get(activeCard.defId).targeting !== 'self') && e.hp > 0} hot={hoverEnemy === e.id && needsTarget && !!activeCard} onHover={(on) => { if (!drag) setHoverEnemy(on ? e.id : null); }} onPick={() => { if (selected) play(selected, e.id); }} />;
          })}
        </section>
      </div>

      <canvas ref={canvas} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true" />
      {arrowFrom && pointer && <svg className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true"><path d={`M${arrowFrom.x} ${arrowFrom.y} Q${arrowFrom.x} ${pointer.y - 60} ${pointer.x} ${pointer.y}`} fill="none" stroke="#ffd98a" strokeWidth="4" className="path-live" strokeLinecap="round" /><circle cx={pointer.x} cy={pointer.y} r="9" fill="none" stroke="#ffd98a" strokeWidth="3" /></svg>}
      {banner && <div className="anim-rise pointer-events-none absolute inset-x-0 top-[24%] z-20 text-center font-display text-[34px] font-bold text-[#ff9a86]" style={{ textShadow: '0 0 24px #000, 0 2px 4px #000' }}>{banner}</div>}

      {/* Controls, left of the hand */}
      <div className="absolute bottom-3 left-3 z-20 flex items-end gap-3">
        <Tip content={<TipText title="Energy">{p.maxEnergy > 0 ? `Refills to ${p.maxEnergy} each turn.` : 'Blood Magic: cards cost HP.'}</TipText>}>
          <div data-energy={p.energy} className="num grid size-[74px] place-items-center rounded-full border-[3px] border-black text-[26px] font-bold text-[#1d0e04]" style={{ background: p.energy > 0 ? 'radial-gradient(circle at 34% 28%, #fff0c0, #e09a34 45%, #6a2c0c)' : 'radial-gradient(circle at 34% 28%, #8a8188, #3d3742 60%, #1c1922)', boxShadow: '0 0 0 2px #d0a448, 0 0 24px rgba(224,154,52,.35)' }}>{p.energy}/{p.maxEnergy}</div>
        </Tip>
        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <FlaskButton run={run} slot="life_flask" hotkey="Q" busy={false} /><FlaskButton run={run} slot="utility_flask" hotkey="W" busy={false} />
            {p.maxAmmo > 0 && <Tip content={<TipText title="Ammo">Spent by Ammo cards. Reload cards refill it.</TipText>}><div className="flex h-[52px] flex-col items-center justify-end gap-1 rounded border border-seam bg-crypt/90 px-2 pb-1" aria-label={`Ammo ${p.ammo} of ${p.maxAmmo}`}><span className="flex gap-[3px]">{Array.from({ length: p.maxAmmo }, (_, i) => <span key={i} className="h-[24px] w-[6px] rounded-t-full" style={{ background: i < p.ammo ? 'linear-gradient(180deg,#c8ffe4,#3f8a68)' : '#2a2630' }} />)}</span><span className="num text-[11px] font-bold text-[#c8ffe4]">{p.ammo}/{p.maxAmmo}</span></div></Tip>}
          </div>
          <div className="flex gap-2">
            <Tip content={<TipText title="Dodge Roll (R)">{dodge ?? `Costs ${dodgeCost(run)} Energy. Gain 1 Evasion Charge.`}</TipText>}><Btn className="!min-h-[32px] !px-2" aria-label="Dodge Roll" aria-keyshortcuts="R" disabled={dodge !== null} onClick={() => dispatch({ type: 'DODGE_ROLL' })}><Icon name="dodge" size={16} />Dodge</Btn></Tip>
            <Tip content={<TipText title="Weapon Set (Tab)">Weapon Set {set === 1 ? 'I' : 'II'} is active, with its passives. Swapping is free, once per turn.</TipText>}><Btn className="!min-h-[32px] !px-2" aria-label={`Swap weapon set, now set ${set}`} aria-keyshortcuts="Tab" disabled={c.swapUsedThisTurn} onClick={() => dispatch({ type: 'SWAP_WEAPON_SET' })}><Icon name="swap" size={16} />Set {set === 1 ? 'I' : 'II'}</Btn></Tip>
          </div>
        </div>
      </div>

      {/* Hand */}
      <div className="absolute bottom-0 left-1/2 z-20 h-0 w-0" aria-label="Your hand" role="group">
        {hand.map((card, i) => {
          const off = i - (hand.length - 1) / 2;
          const isDrag = drag?.id === card.instanceId && drag.moved;
          const up = (hoverCard === card.instanceId || selected === card.instanceId) && !isDrag;
          const why = live && !playing ? whyUnplayable(live, card) : null;
          const pv = up && activeId === card.instanceId ? previews.first : null;
          const total = pv ? Object.values(pv.enemies).reduce((a, d) => Math.max(a, d.damage), 0) : 0;
          const style: CSSProperties = isDrag
            ? { transform: `translate(${drag.x - box.w / 2 - CARD_W / 2}px, ${drag.y - box.h - CARD_H / 2}px) scale(.92)`, zIndex: 60, pointerEvents: 'none', opacity: needsTarget ? 0.8 : 1 }
            : { transform: `translate(${off * spread - CARD_W / 2}px, ${(up ? -CARD_H - 34 : -CARD_H + 38 + Math.abs(off) ** 1.7 * 3.2)}px) rotate(${up ? 0 : off * fan}deg) scale(${up ? 1.24 : 1})`, zIndex: up ? 50 : 10 + i };
          return (
            <div key={card.instanceId} className="absolute left-0 top-0 origin-bottom transition-transform duration-150 ease-out" style={style}>
                <button type="button" data-hand={i} data-instance={card.instanceId} aria-label={`${Cards.get(card.defId).name}${why ? `, ${why}` : ''}`} className="block touch-none rounded-lg text-left"
                  onPointerDown={(e) => onDown(e, card.instanceId)} onPointerEnter={() => { if (!drag) { setHoverCard(card.instanceId); synth.play('card_hover'); } }} onPointerLeave={() => { if (!drag) setHoverCard((h) => (h === card.instanceId ? null : h)); }}
                  onFocus={(e) => { if (e.target.matches(':focus-visible')) setHoverCard(card.instanceId); }} onBlur={() => setHoverCard((h) => (h === card.instanceId ? null : h))}
                  onClick={() => { if (!suppressClick.current) pickCard(card.instanceId); }}>
                  {/* Keeps the pointer on the card after it lifts, so hover cannot flicker. */}
                  {up && <span className="absolute -bottom-[60px] -left-[10px] -right-[10px] top-0" />}
                  <CardView card={card} cost={getCardCost(run, card)} selected={selected === card.instanceId} dimmed={why !== null}
                    live={pv && (total > 0 || pv.guard > 0) ? <>{total > 0 && <span className="text-[#ffe2a3]">{total}{pv.uncertain ? '~' : ''} dmg{pv.critChance > 0 && ` · ${Math.round(pv.critChance)}% crit`}</span>}{pv.guard > 0 && <span className="text-[#cdd2dc]">+{pv.guard} Guard</span>}</> : undefined} />
                </button>
              {up && !drag && <div className="panel pointer-events-none absolute bottom-0 w-[236px] origin-bottom-left p-3 text-[12px] empty:hidden" style={{ ...(off * spread > box.w / 2 - 380 ? { right: CARD_W + 14 } : { left: CARD_W + 14 }), background: '#0f0d13', scale: '.81' }}><CardDetails card={card} extra={why ? <span className="text-[#ff958a]">{why}</span> : null} /></div>}
              {i < 9 && !up && !isDrag && <span className="num pointer-events-none absolute -top-[8px] left-1/2 -translate-x-1/2 rounded bg-black/80 px-1.5 text-[10px] font-bold text-ash">{i + 1}</span>}
            </div>
          );
        })}
      </div>

      {/* Piles and end turn */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="num flex gap-1.5 text-[11px] font-bold">{([['Draw', c.drawPile], ['Discard', c.discardPile], ['Exhaust', c.exhaustPile]] as const).map(([label, pile]) => <Tip key={label} content={<TipText title={`${label} pile`}>{pile.length === 0 ? 'Empty.' : [...pile.reduce((m, k) => m.set(Cards.get(k.defId).name, (m.get(Cards.get(k.defId).name) ?? 0) + 1), new Map<string, number>())].sort().map(([n, q]) => (q > 1 ? `${n} x${q}` : n)).join(', ')}</TipText>}><span className="chip" tabIndex={0}>{label} {pile.length}</span></Tip>)}</div>
        <Btn primary data-end-turn aria-keyshortcuts="E" className="!min-h-[52px] !px-7 !text-[17px]" onClick={endTurn}>End Turn <span className="num text-[11px] opacity-80">E</span></Btn>
        <span className="num text-[11px] text-ash">Turn {c.turn}</span>
      </div>
      <span className="sr-only" aria-live="polite">{`Turn ${c.turn}. ${p.energy} Energy.`}</span>
      {c.hand.some((k) => k.afflictions.length > 0) && <span className="sr-only">{Object.values(AFFLICTIONS).map((a) => `${a.name}: ${a.description}`).join(' ')}</span>}
    </div>
  );
}
