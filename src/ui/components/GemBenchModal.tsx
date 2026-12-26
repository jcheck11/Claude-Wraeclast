import { useState } from 'react';
import { Cards, Spirits, Supports } from '../../content';
import { isCraftable } from '../../engine/cards';
import { CURRENCIES, CURRENCY_IDS, whyCannotCraft } from '../../engine/crafting';
import { canEditBuild, craftTarget, SPIRIT_SOCKETS, whyCannotSocket, whyCannotToggleSpirit, whyCannotUseOrbs } from '../../engine/run';
import { reservedSpirit, spiritCost } from '../../engine/stats';
import type { CurrencyId, EquipmentItem, GameAction, RunState } from '../../engine/types';
import { synth } from '../../audio/synth';
import { useGame } from '../store';
import { CardDetails, CardView, RARITY_TEXT, SupportTip } from './CardView';
import { EmptySocket, GemIcon, OrbIcon } from './icons';
import { Bar, Btn, Confirm, Modal, Tip } from './kit';
import { ItemInfo, SLOT_NAME } from './shared';

type Target = { kind: 'card' | 'spirit' | 'equipment'; id: string };

/** Left: everything you own. Center: sockets and gems. Right: Currency Orbs. */
export function GemBenchModal({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const setModal = useGame((s) => s.setModal);
  const cards = run.deck.filter(isCraftable);
  const gear = Object.values(run.equipment).filter((e): e is EquipmentItem => !!e);
  const [tab, setTab] = useState<Target['kind']>('card');
  const [picked, setPicked] = useState<Target | null>(null);
  const [vaal, setVaal] = useState(false);
  const [over, setOver] = useState(false);
  const target: Target = picked && (picked.kind === 'card' ? cards.some((c) => c.instanceId === picked.id) : picked.kind === 'spirit' ? run.spiritCards.some((s) => s.defId === picked.id) : gear.some((g) => g.instanceId === picked.id))
    ? picked : { kind: 'card', id: cards[0]?.instanceId ?? '' };
  const card = target.kind === 'card' ? cards.find((c) => c.instanceId === target.id) : undefined;
  const spirit = target.kind === 'spirit' ? run.spiritCards.find((s) => s.defId === target.id) : undefined;
  const item = target.kind === 'equipment' ? gear.find((g) => g.instanceId === target.id) : undefined;
  const editable = canEditBuild(run);
  const orbBlock = whyCannotUseOrbs(run);

  const act = (a: GameAction): boolean => dispatch(a);
  const socket = (supportId: string): void => {
    if (target.kind === 'equipment') return;
    if (act({ type: 'SOCKET_SUPPORT', targetKind: target.kind, targetId: target.id, supportId })) synth.play('socket_click');
  };
  const unsocket = (i: number): void => {
    if (target.kind === 'equipment') return;
    if (act({ type: 'UNSOCKET_SUPPORT', targetKind: target.kind, targetId: target.id, socketIndex: i })) synth.play('socket_click');
  };
  const orbReason = (orb: CurrencyId): string | null => {
    if (orbBlock) return orbBlock;
    if (run.currencies[orb] <= 0) return 'You have none';
    if (target.kind === 'spirit') return 'Orbs work on cards and gear';
    const t = craftTarget(run, target.kind, target.id);
    return t ? whyCannotCraft(orb, t) : 'Nothing selected';
  };
  const apply = (orb: CurrencyId): void => {
    if (target.kind === 'spirit') return;
    act({ type: 'APPLY_CURRENCY', orb, targetKind: target.kind, targetId: target.id });
  };
  const gems = [...new Set(run.supportInventory)].sort((a, b) => Supports.get(a).name.localeCompare(Supports.get(b).name));
  const reserved = reservedSpirit(run);
  const row = (on: boolean): string => `flex w-full items-center gap-2 rounded border px-2.5 py-1.5 text-left ${on ? 'border-gold bg-[#2b2312]' : 'border-transparent hover:bg-slab'}`;
  return (
    <Modal title="Gem and Crafting Bench" onClose={() => setModal(null)} height="min(720px, 92vh)">
      <div className="grid h-full grid-cols-[270px_1fr_290px]">
        <div className="flex min-h-0 flex-col border-r border-seam">
          <div className="flex gap-1 p-3">{([['card', 'Deck'], ['spirit', 'Spirits'], ['equipment', 'Gear']] as const).map(([k, l]) => <Btn key={k} data-tab={k} on={tab === k} className="!min-h-[30px] flex-1 !px-2" onClick={() => setTab(k)}>{l}</Btn>)}</div>
          <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
            {tab === 'card' && cards.map((c) => (
              <Tip key={c.instanceId} as="div" className="block" content={<CardDetails card={c} />}>
                <button type="button" data-bench-target={c.instanceId} className={row(target.id === c.instanceId)} onClick={() => setPicked({ kind: 'card', id: c.instanceId })}>
                  <span className="flex-1 truncate font-semibold" style={{ color: c.corrupted ? '#ff7a6a' : RARITY_TEXT[c.rarity] }}>{Cards.get(c.defId).name}</span>
                  <span className="flex">{Array.from({ length: c.maxSockets }, (_, i) => (c.socketedSupportIds[i] ? <GemIcon key={i} id={c.socketedSupportIds[i]} size={14} /> : <EmptySocket key={i} size={14} />))}</span>
                </button>
              </Tip>
            ))}
            {tab === 'spirit' && (
              <>
                <div className="mb-3"><div className="mb-1 flex justify-between text-[12px] text-ash"><span>Spirit reserved</span><span className="num">{reserved}/{run.maxSpirit}</span></div><Bar title="Spirit reserved" value={reserved} max={run.maxSpirit} color="linear-gradient(180deg,#b98af0,#4c2c78)" height={10} /></div>
                {run.spiritCards.map((s) => {
                  const why = whyCannotToggleSpirit(run, s.defId);
                  return (
                    <div key={s.defId} className="mb-1 flex items-center gap-1">
                      <button type="button" data-bench-target={s.defId} className={row(target.id === s.defId)} onClick={() => setPicked({ kind: 'spirit', id: s.defId })}><span className="flex-1 font-semibold text-doom">{Spirits.get(s.defId).name}</span><span className="num text-[11.5px] text-ash">{spiritCost(run, s)}</span></button>
                      <Tip content={why ?? (s.active ? 'Stop reserving Spirit' : 'Reserve Spirit')}><Btn on={s.active} data-spirit={s.defId} className="!min-h-[30px] !px-2" disabled={why !== null} onClick={() => act({ type: 'TOGGLE_SPIRIT_CARD', defId: s.defId })}>{s.active ? 'On' : 'Off'}</Btn></Tip>
                    </div>
                  );
                })}
              </>
            )}
            {tab === 'equipment' && gear.map((g) => <button key={g.instanceId} type="button" data-bench-target={g.instanceId} className={`${row(target.id === g.instanceId)} flex-col !items-start !gap-0`} onClick={() => setPicked({ kind: 'equipment', id: g.instanceId })}><span className="font-semibold" style={{ color: g.corrupted ? '#ff7a6a' : RARITY_TEXT[g.rarity] }}>{g.name}</span><span className="text-[11.5px] text-ash">{SLOT_NAME[g.slot]}</span></button>)}
          </div>
        </div>

        <div className="flex min-h-0 flex-col">
          <div className={`flex min-h-[330px] flex-none items-center justify-center gap-8 p-5 transition-colors ${over ? 'bg-[#1e2a1e]' : ''}`} data-dropzone
            onDragOver={(e) => { if (target.kind !== 'equipment') { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const id = e.dataTransfer.getData('text/plain'); if (Supports.has(id)) socket(id); }}>
            {card && <div className="scale-[1.13]"><CardView card={card} onSocket={editable ? unsocket : undefined} /></div>}
            {card && <div className="max-w-[260px] text-[13px]"><CardDetails card={card} />{card.socketedSupportIds.length > 0 && editable && <p className="mt-2 text-ash">Click a socketed gem to take it out.</p>}{card.corrupted && <p className="mt-2 text-ash">Corrupted cards still accept Support Gems.</p>}</div>}
            {spirit && (
              <div className="panel max-w-[430px] p-5">
                <h3 className="text-[18px] font-bold text-doom">{Spirits.get(spirit.defId).name}</h3>
                <p className="my-2">{Spirits.get(spirit.defId).description}</p>
                <p className="mb-3 text-[12.5px] text-ash">{Spirits.get(spirit.defId).tags.join(' · ')} · reserves <span className="num">{spiritCost(run, spirit)}</span> Spirit. Each gem raises the cost.</p>
                <div className="flex gap-3">{Array.from({ length: SPIRIT_SOCKETS }, (_, i) => spirit.socketedSupportIds[i] ? <Tip key={i} content={<SupportTip id={spirit.socketedSupportIds[i]} />}><button type="button" aria-label={`Remove ${Supports.get(spirit.socketedSupportIds[i]).name}`} disabled={!editable} onClick={() => unsocket(i)}><GemIcon id={spirit.socketedSupportIds[i]} size={32} /></button></Tip> : <EmptySocket key={i} size={32} />)}</div>
              </div>
            )}
            {item && <div className="panel max-w-[400px] p-5 text-[14px]"><ItemInfo item={item} /></div>}
          </div>
          <div className="min-h-0 flex-1 overflow-auto border-t border-seam p-4">
            <h3 className="mb-3 font-bold">Support Gems</h3>
            {gems.length === 0 && <p className="text-ash">No loose gems. Win fights or visit Merchants to find more.</p>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(205px,1fr))] gap-2">
              {gems.map((id) => {
                const why = target.kind === 'equipment' ? 'Gear has no gem sockets' : whyCannotSocket(run, target.kind, target.id, id);
                const n = run.supportInventory.filter((x) => x === id).length;
                return (
                  <Tip key={id} as="div" className="block" content={<SupportTip id={id} note={<div className={`mt-1 font-semibold ${why ? 'text-[#ff958a]' : 'text-[#8fdc98]'}`}>{why ?? 'Fits this target'}</div>} />}>
                    <button type="button" data-gem={id} data-legal={why === null} draggable={why === null} aria-disabled={why !== null} onDragStart={(e) => e.dataTransfer.setData('text/plain', id)} onClick={() => { if (!why) socket(id); }}
                      className="flex w-full items-center gap-2 rounded border-2 bg-crypt p-2 text-left" style={{ borderColor: why ? '#7c2b28' : '#3f8a52', cursor: why ? 'not-allowed' : 'grab' }}>
                      <GemIcon id={id} size={24} /><span className="min-w-0 flex-1"><b className="block truncate">{Supports.get(id).name}{n > 1 && <span className="num text-ash"> x{n}</span>}</b><span className={`block truncate text-[11.5px] ${why ? 'text-[#ff958a]' : 'text-[#8fdc98]'}`}>{why ?? 'Fits'}</span></span>
                    </button>
                  </Tip>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-2 overflow-auto border-l border-seam p-4">
          <h3 className="font-bold">Currency Orbs</h3>
          <p className="mb-1 text-[12.5px] text-ash">{orbBlock ? `${orbBlock}.` : 'Click an orb to use it on the selected card or gear.'}</p>
          {CURRENCY_IDS.map((id) => {
            const why = orbReason(id);
            return (
              <button key={id} type="button" data-orb={id} disabled={why !== null} onClick={() => (id === 'vaal' ? setVaal(true) : apply(id))} className="panel flex items-start gap-3 p-2.5 text-left enabled:hover:border-gold disabled:opacity-60" style={id === 'vaal' ? { borderColor: '#7c2b28' } : undefined}>
                <OrbIcon id={id} size={28} /><span className="flex-1 text-[12px]"><b className="flex justify-between text-[13px]">{CURRENCIES[id].name}<span className="num">{run.currencies[id]}</span></b><span className="text-ash">{CURRENCIES[id].description}</span>{why && !orbBlock && <span className="mt-0.5 block text-[#ff958a]">{why}</span>}</span>
              </button>
            );
          })}
        </div>
      </div>
      {vaal && <Confirm title="Corrupt this forever?" body={<>A Vaal Orb can empower it, add a socket, mutate it or ruin it. <b className="text-bone">It can never be crafted again.</b> Outcomes: 35% Empowered, 25% Socket, 25% Mutation, 15% Bricked.</>} yes="Corrupt it" onNo={() => setVaal(false)} onYes={() => { setVaal(false); apply('vaal'); }} />}
    </Modal>
  );
}
