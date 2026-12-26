import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ascendancies, Passives } from '../../content';
import { PASSIVE_NODES, RADII } from '../../content/passiveNodes';
import { allocationCost, allocationOf, pathTo, weaponPoints, WEAPON_SET_CAP, whyCannotAllocate, type AllocationMode } from '../../engine/passiveTree';
import { canEditBuild, whyCannotRespec } from '../../engine/run';
import type { PassiveNodeDef, RunState } from '../../engine/types';
import { synth } from '../../audio/synth';
import { useGame } from '../store';
import { Btn, Modal } from './kit';

const MODES: [AllocationMode, string, string][] = [['shared', 'Shared', '#e8c46a'], ['set1', 'Weapon Set I', '#ff8a6a'], ['set2', 'Weapon Set II', '#6ab8ff']];
const MODE_COLOR: Record<AllocationMode, string> = { shared: '#e8c46a', set1: '#ff8a6a', set2: '#6ab8ff' };
const SECTOR: Record<PassiveNodeDef['sector'], string> = { STR: '#c25548', DEX: '#4fa868', INT: '#5088cc', 'STR/DEX': '#a98a48', 'DEX/INT': '#48a0a0', 'INT/STR': '#9068b8' };
const SIZE: Record<PassiveNodeDef['kind'], number> = { origin: 19, minor: 9, notable: 14.5, keystone: 21 };
const at = (n: PassiveNodeDef): { x: number; y: number } => { const a = (n.angle * Math.PI) / 180; const r = n.kind === 'origin' ? 72 : n.radius; return { x: Math.cos(a) * r, y: -Math.sin(a) * r }; };
const EDGES = PASSIVE_NODES.flatMap((n) => n.edges.filter((e) => n.id < e).map((e) => [n, Passives.get(e)] as const));

interface View { x: number; y: number; k: number }

export function PassiveTreeModal({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const setModal = useGame((s) => s.setModal);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 0 });
  const [mode, setMode] = useState<AllocationMode>('shared');
  const [query, setQuery] = useState('');
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const t = run.passiveTree;
  const editable = canEditBuild(run);
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => new Set(q.length < 2 ? [] : PASSIVE_NODES.filter((n) => `${n.name} ${n.description} ${n.cluster} ${n.sector}`.toLowerCase().includes(q)).map((n) => n.id)), [q]);
  const focusId = hover ?? selected;
  const path = useMemo(() => (focusId && !allocationOf(t, focusId) ? pathTo(t, focusId) : null), [focusId, t]);

  useEffect(() => {
    const el = canvas.current?.parentElement;
    if (!el) return;
    const fit = (): void => {
      setBox({ w: el.clientWidth, h: el.clientHeight });
      setView((v) => (v.k ? v : { x: 0, y: 0, k: Math.min(el.clientWidth, el.clientHeight) / (RADII.rim * 2 + 90) }));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ---- drawing ---- */
  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext('2d');
    if (!el || !c || !view.k) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    el.width = Math.round(box.w * dpr);
    el.height = Math.round(box.h * dpr);
    c.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * (box.w / 2 + view.x), dpr * (box.h / 2 + view.y));
    const bg = c.createRadialGradient(0, 0, 40, 0, 0, 560);
    bg.addColorStop(0, '#241f2b');
    bg.addColorStop(1, '#0b0a0d');
    c.fillStyle = bg;
    c.fillRect(-3000, -3000, 6000, 6000);
    c.strokeStyle = 'rgba(208,164,72,.13)';
    for (const r of [RADII.inner, RADII.mid, RADII.outer, RADII.rim]) { c.lineWidth = 1; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
    const onPath = new Set(path ?? []);
    for (const [a, b] of EDGES) {
      const [p1, p2] = [at(a), at(b)];
      const [m1, m2] = [allocationOf(t, a.id), allocationOf(t, b.id)];
      const live = m1 && m2 && (m1 === m2 || m1 === 'shared' || m2 === 'shared');
      const hint = (onPath.has(a.id) || m1 === 'shared') && (onPath.has(b.id) || m2 === 'shared') && (onPath.has(a.id) || onPath.has(b.id));
      c.strokeStyle = live ? MODE_COLOR[m1 === 'shared' ? m2! : m1!] : hint ? '#fff1c8' : '#4a4354';
      c.lineWidth = live ? 5 : hint ? 3 : 2;
      c.setLineDash(hint && !live ? [7, 6] : []);
      c.beginPath();
      c.moveTo(p1.x, p1.y);
      if (a.radius === b.radius && a.kind !== 'origin') { const mid = (Math.atan2(p1.y + p2.y, p1.x + p2.x)); const r = a.radius * 1.035; c.quadraticCurveTo(Math.cos(mid) * r, Math.sin(mid) * r, p2.x, p2.y); } else c.lineTo(p2.x, p2.y);
      c.stroke();
    }
    c.setLineDash([]);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const n of PASSIVE_NODES) {
      const p = at(n);
      const owner = allocationOf(t, n.id);
      const open = !owner && editable && whyCannotAllocate(t, n.id, mode) === null;
      const r = SIZE[n.kind];
      c.save();
      c.translate(p.x, p.y);
      if (matches.has(n.id)) { c.shadowColor = '#ffd24a'; c.shadowBlur = 26; c.strokeStyle = '#ffd24a'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r + 8, 0, Math.PI * 2); c.stroke(); }
      if (owner) { c.shadowColor = MODE_COLOR[owner]; c.shadowBlur = 16; }
      c.beginPath();
      if (n.kind === 'keystone') for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r);
      else if (n.kind === 'notable') for (let i = 0; i < 4; i++) c.lineTo(Math.cos((i / 4) * Math.PI * 2) * r * 1.15, Math.sin((i / 4) * Math.PI * 2) * r * 1.15);
      else c.arc(0, 0, r, 0, Math.PI * 2);
      c.closePath();
      c.fillStyle = owner ? MODE_COLOR[owner] : '#1b1822';
      c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = n.id === selected ? '#ffffff' : owner ? '#fff6dc' : open ? '#fff1c8' : SECTOR[n.sector];
      c.lineWidth = n.id === selected || n.id === hover ? 4 : open ? 3 : 2.2;
      c.stroke();
      if (!owner && n.kind !== 'minor') { c.fillStyle = SECTOR[n.sector]; c.beginPath(); c.arc(0, 0, r * 0.42, 0, Math.PI * 2); c.fill(); }
      if (matches.size > 0 && !matches.has(n.id) && !owner) { c.globalAlpha = 0.45; c.fillStyle = '#0b0a0d'; c.beginPath(); c.arc(0, 0, r + 3, 0, Math.PI * 2); c.fill(); }
      c.restore();
      if ((n.kind === 'keystone' || n.kind === 'origin' || (n.kind === 'notable' && view.k > 1.05)) && (matches.size === 0 || matches.has(n.id))) {
        c.font = `600 ${n.kind === 'keystone' ? 14 : n.kind === 'origin' ? 12 : 10.5}px Inter, sans-serif`;
        c.fillStyle = owner ? '#ffe9b8' : '#c9beac';
        c.strokeStyle = '#0b0a0d';
        c.lineWidth = 4;
        const label = n.name.replace("'s Origin", '');
        c.strokeText(label, p.x, p.y + r + 13);
        c.fillText(label, p.x, p.y + r + 13);
      }
    }
  }, [box, view, t, mode, hover, selected, matches, path, editable]);

  /* ---- input ---- */
  const hit = (e: React.PointerEvent): string | null => {
    const r = canvas.current!.getBoundingClientRect();
    const x = (e.clientX - r.left - box.w / 2 - view.x) / view.k;
    const y = (e.clientY - r.top - box.h / 2 - view.y) / view.k;
    let best: string | null = null;
    let d = Infinity;
    for (const n of PASSIVE_NODES) { const p = at(n); const q2 = Math.hypot(p.x - x, p.y - y); if (q2 < SIZE[n.kind] + 7 && q2 < d) { d = q2; best = n.id; } }
    return best;
  };
  const zoom = useCallback((f: number, cx = 0, cy = 0) => setView((v) => {
    const k = Math.max(0.4, Math.min(2.6, v.k * f));
    const s = k / v.k;
    return { k, x: cx - (cx - v.x) * s, y: cy - (cy - v.y) * s };
  }), []);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent): void => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.13 : 1 / 1.13, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);
  const allocate = (id: string): void => {
    if (dispatch({ type: 'ALLOCATE_PASSIVE', nodeId: id, mode })) synth.play('socket_click');
  };
  const refund = (id: string): void => { if (dispatch({ type: 'REFUND_PASSIVE', nodeId: id })) synth.play('ui_click'); };
  const click = (id: string): void => {
    if (selected === id && !allocationOf(t, id)) allocate(id);
    else setSelected(id);
  };
  const center = (id: string): void => { const p = at(Passives.get(id)); setSelected(id); setView((v) => { const k = Math.max(1.1, v.k); return { k, x: -p.x * k, y: -p.y * k }; }); };

  const info = focusId ? Passives.get(focusId) : null;
  const owner = info ? allocationOf(t, info.id) : null;
  const why = info && !owner ? (editable ? whyCannotAllocate(t, info.id, mode) : 'Only outside combat') : null;
  const noRefund = info && owner ? whyCannotRespec(run, info.id) : null;
  const fireLeft = run.phase === 'campfire' && run.campfire ? run.campfire.respecsLeft : 0;
  const asc = run.ascendancyId ? Ascendancies.get(run.ascendancyId) : null;
  return (
    <Modal title="Passive Skill Tree" onClose={() => setModal(null)} width="min(1400px, 98vw)" height="min(880px, 95vh)" aside={<span className="num rounded bg-gold px-2.5 py-0.5 text-[14px] font-bold text-black" data-points={t.unspentPoints}>{t.unspentPoints} point{t.unspentPoints === 1 ? '' : 's'}</span>}>
      <div className="grid h-full grid-cols-[1fr_310px]">
        <div className="relative min-h-0 overflow-hidden">
          <canvas ref={canvas} data-tree data-view={`${view.x},${view.y},${view.k}`} role="img" aria-label="Passive tree. Use the search box to select nodes with the keyboard." className="absolute inset-0 h-full w-full touch-none" style={{ cursor: hover ? 'pointer' : 'grab' }}
            onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return setHover(hit(e));
              if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
              d.moved = true;
              setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
            }}
            onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && !d.moved) { const id = hit(e); if (id) click(id); else setSelected(null); } }}
            onPointerLeave={() => setHover(null)} />
          <div className="absolute bottom-3 left-3 flex gap-1"><Btn aria-label="Zoom in" className="num !w-[36px] !px-0" onClick={() => zoom(1.25)}>+</Btn><Btn aria-label="Zoom out" className="num !w-[36px] !px-0" onClick={() => zoom(0.8)}>−</Btn><Btn onClick={() => setView({ x: 0, y: 0, k: Math.min(box.w, box.h) / (RADII.rim * 2 + 90) })}>Fit</Btn></div>
        </div>
        <aside className="flex min-h-0 flex-col gap-4 overflow-auto border-l border-seam p-4">
          <div>
            <div className="mb-1.5 text-[12.5px] font-semibold text-ash">Allocate to</div>
            <div className="flex flex-col gap-1" role="radiogroup" aria-label="Allocation mode">
              {MODES.map(([m, label, color]) => <button key={m} type="button" role="radio" aria-checked={mode === m} data-mode={m} onClick={() => setMode(m)} className={`btn !justify-start ${mode === m ? 'btn-on' : ''}`}><span className="size-3 rounded-full" style={{ background: color }} />{label}<span className="num ml-auto text-[11.5px] text-ash">{m === 'shared' ? t.allocatedShared.length - 1 : `${(m === 'set1' ? t.allocatedSet1 : t.allocatedSet2).length}/${WEAPON_SET_CAP}`}</span></button>)}
            </div>
            <p className="mt-1.5 text-[12px] text-ash">{mode === 'shared' ? 'Always active.' : `Active only with this Weapon Set. One point can hold a Set I and a Set II node (${weaponPoints(t)} used).`}</p>
          </div>
          <div>
            <input data-search className="field w-full" type="search" placeholder="Search nodes" aria-label="Search nodes" value={query} onChange={(e) => setQuery(e.target.value)} />
            {matches.size > 0 && <div className="mt-2 flex max-h-[170px] flex-col overflow-auto">{[...matches].map((id) => <button key={id} type="button" data-result={id} className="rounded px-2 py-1 text-left hover:bg-slab" onClick={() => center(id)}><b className="text-gold">{Passives.get(id).name}</b> <span className="text-[12px] text-ash">{Passives.get(id).description}</span></button>)}</div>}
            {q.length >= 2 && matches.size === 0 && <p className="mt-2 text-ash">No node matches "{query}".</p>}
          </div>
          <div className="panel min-h-[176px] p-4" data-node-info={info?.id}>
            {info ? (
              <div className="flex h-full flex-col gap-2">
                <div><h3 className="text-[16px] font-bold" style={{ color: owner ? MODE_COLOR[owner] : '#e4dac6' }}>{info.name}</h3><div className="text-[12px] capitalize text-ash">{info.kind} · {info.cluster}</div></div>
                <p>{info.description}</p>
                {owner ? (
                  <><p className="text-[12.5px]" style={{ color: MODE_COLOR[owner] }}>Allocated: {MODES.find(([m]) => m === owner)![1]}</p>{info.kind !== 'origin' && <><Btn disabled={noRefund !== null} onClick={() => refund(info.id)}>Refund</Btn>{noRefund && <p className="text-[12.5px] text-ash">{noRefund}.</p>}</>}</>
                ) : (
                  <><Btn primary data-allocate disabled={why !== null} onClick={() => allocate(info.id)}>Allocate{allocationCost(t, mode) === 0 ? ' (free slot)' : ''}</Btn>{why && <p className="text-[12.5px] text-[#ff958a]">{why}.{path && path.length > 1 && <span className="text-ash"> {path.length} points away.</span>}</p>}</>
                )}
              </div>
            ) : <p className="text-ash">Select a node to see what it does. Click it again to allocate it.</p>}
          </div>
          <p className="text-[12.5px] text-ash">Refunds: {fireLeft + t.freeRespecsRemaining > 0 ? <span className="num">{fireLeft + t.freeRespecsRemaining} available</span> : 'available at Campfires'}.</p>
          <div>
            <h3 className="mb-1 font-bold">{asc ? asc.name : 'No Ascendancy'}</h3>
            {asc ? run.allocatedAscendancyNodes.map((id) => { const n = asc.nodes.find((x) => x.id === id)!; return <p key={id} className="mb-1.5 text-[12.5px]"><b className="text-gold">{n.name}.</b> {n.description}</p>; }) : <p className="text-[12.5px] text-ash">Clear Tier 0 to unlock Ascendancies for later runs.</p>}
          </div>
        </aside>
      </div>
    </Modal>
  );
}
