import { useEffect, useMemo, useRef } from 'react';
import { BIOMES } from '../../content/enemies';
import { CLASSES } from '../../content/classes';
import { mulberry32, hashString } from '../../engine/rng';
import { reachableNodes } from '../../engine/mapGen';
import type { MapNode, NodeType, RunState } from '../../engine/types';
import { backdropUrl } from '../art/backdrop';
import { useGame } from '../store';
import { NODE_COLOR, NODE_LABEL, NodeIcon } from './icons';
import { Tip, TipText } from './kit';
import { biomeKey } from './shared';
import { Sprite } from './Sprite';

const COL = 92;
const ROW = 88;
const NODE_HINT: Record<NodeType, string> = {
  combat: 'Fight 1 to 4 monsters for Gold, a card or gem, and maybe an orb.', elite: 'A harder fight with Rare Modifiers. Always drops gear and an orb.', event: 'A choice with a price.',
  campfire: 'Rest, craft with orbs, or advance a Quest.', merchant: 'Buy cards, gems, gear and orbs. Remove a card.', treasure: 'A Unique item or a Blessing.', boss: 'Defeat it to finish the Act.',
};

export function MapView({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const scroller = useRef<HTMLDivElement>(null);
  const biome = BIOMES[biomeKey(run)];
  const rows = Math.max(...run.map.nodes.map((n) => n.row));
  const reachable = new Set(run.phase === 'map' ? reachableNodes(run.map) : []);
  const visited = new Set(run.map.visited);
  const height = rows * ROW + 186;
  const width = COL * 7 + 40;
  const pos = useMemo(() => new Map(run.map.nodes.map((n) => {
    const rand = mulberry32(hashString(`${run.rng.seed}|${run.act}|${n.id}`));
    const jitter = n.type === 'boss' || rows < 5 ? 0 : 1;
    return [n.id, { x: 20 + n.col * COL + COL / 2 + (rand() - 0.5) * 26 * jitter, y: height - 128 - (n.row - 1) * ROW + (rand() - 0.5) * 20 * jitter }];
  })), [run.map.nodes, run.rng.seed, run.act, height, rows]);
  const here = run.map.currentNodeId ? pos.get(run.map.currentNodeId) : undefined;
  const token = here ?? { x: width / 2, y: height - 22 };

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: token.y - el.clientHeight * 0.62, behavior: 'smooth' });
  }, [token.y]);

  const edgeState = (from: MapNode, to: string): 'walked' | 'open' | 'far' => {
    const i = run.map.visited.indexOf(from.id);
    if (i >= 0 && run.map.visited[i + 1] === to) return 'walked';
    return from.id === run.map.currentNodeId && reachable.has(to) ? 'open' : 'far';
  };
  return (
    <div className="absolute inset-0 flex bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgba(8,7,10,.62), rgba(8,7,10,.84)), url(${backdropUrl(biomeKey(run))})` }}>
      <aside className="flex w-[262px] flex-none flex-col gap-5 p-6">
        <div><h1 className="text-[25px] font-bold leading-tight" style={{ color: biome.accent }}>{run.endlessWave > 0 ? `Endless Wave ${run.endlessWave}` : biome.name}</h1><p className="mt-1 text-ash">{run.endlessWave > 0 ? 'Three fights, then a choice.' : biome.tagline}</p></div>
        <ul className="flex flex-col gap-2 text-[13px]">
          {(Object.keys(NODE_LABEL) as NodeType[]).map((t) => <li key={t} className="flex items-center gap-2" style={{ color: NODE_COLOR[t] }}><NodeIcon type={t} size={18} /><span className="text-bone">{NODE_LABEL[t]}</span></li>)}
        </ul>
        {run.passiveTree.unspentPoints > 0 && <button type="button" className="btn btn-on" onClick={() => useGame.getState().setModal('tree')}>Spend {run.passiveTree.unspentPoints} Passive Point{run.passiveTree.unspentPoints > 1 ? 's' : ''}</button>}
        {run.supportInventory.length > 0 && <button type="button" className="btn" onClick={() => useGame.getState().setModal('bench')}>Socket {run.supportInventory.length} loose gem{run.supportInventory.length > 1 ? 's' : ''}</button>}
      </aside>
      <div ref={scroller} data-map className="flex-1 overflow-y-auto">
        <div className="relative mx-auto" style={{ width, height, background: 'linear-gradient(90deg, transparent, rgba(24,20,28,.78) 9%, rgba(24,20,28,.78) 91%, transparent)' }}>
          <svg className="absolute inset-0" width={width} height={height} aria-hidden="true">
            {run.map.nodes.flatMap((n) => n.next.map((to) => {
              const a = pos.get(n.id)!;
              const b = pos.get(to)!;
              const s = edgeState(n, to);
              return <path key={`${n.id}${to}`} d={`M${a.x} ${a.y} C${a.x} ${a.y - ROW * 0.45} ${b.x} ${b.y + ROW * 0.45} ${b.x} ${b.y}`} fill="none" stroke={s === 'walked' ? '#d0a448' : s === 'open' ? '#ffe2a3' : '#5a5165'} strokeWidth={s === 'far' ? 2 : 3.5} className={s === 'open' ? 'path-live' : undefined} style={{ filter: s === 'far' ? undefined : 'drop-shadow(0 0 5px #d0a448)' }} />;
            }))}
          </svg>
          {run.map.nodes.map((n) => {
            const p = pos.get(n.id)!;
            const open = reachable.has(n.id);
            const been = visited.has(n.id);
            const size = n.type === 'boss' ? 78 : 46;
            return (
              <div key={n.id} className="absolute" style={{ left: p.x - size / 2, top: p.y - size / 2 }}>
                <Tip content={<TipText title={NODE_LABEL[n.type]} color={NODE_COLOR[n.type]}>{NODE_HINT[n.type]}</TipText>}>
                  <button type="button" data-node={n.type} data-node-id={n.id} data-open={open} disabled={!open} aria-label={`${NODE_LABEL[n.type]}, row ${n.row}${open ? ', reachable' : ''}`} onClick={() => dispatch({ type: 'MOVE_TO_NODE', nodeId: n.id })}
                    className={`relative grid place-items-center rounded-full border-2 transition-transform ${open ? 'cursor-pointer hover:scale-110' : ''}`}
                    style={{ width: size, height: size, color: been ? '#8b8273' : NODE_COLOR[n.type], background: been ? '#1a171e' : '#0e0c12', borderColor: open ? '#ffe2a3' : been ? '#6a5a34' : '#453e50', opacity: open || been || n.type === 'boss' ? 1 : 0.82 }}>
                    {open && <span className="anim-pulse absolute -inset-[6px] rounded-full border-2 border-gold" />}
                    <NodeIcon type={n.type} size={n.type === 'boss' ? 42 : 25} />
                  </button>
                </Tip>
              </div>
            );
          })}
          <div className="pointer-events-none absolute transition-all duration-500 ease-in-out" style={{ left: token.x - 44, top: token.y - 78 }} aria-hidden="true"><div className="anim-bob"><Sprite id="map-token" seedId={run.classId} spec={CLASSES[run.classId].sprite} size={66} /></div></div>
        </div>
      </div>
      <aside className="w-[262px] flex-none" />
    </div>
  );
}
