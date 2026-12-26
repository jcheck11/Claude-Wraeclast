import { useState } from 'react';
import { Ancients, Cards, Events } from '../../content';
import { isQuest } from '../../engine/cards';
import { CURRENCIES } from '../../engine/crafting';
import { QUEST_TEXT } from '../../engine/describe';
import { eventOptionBlocked, removalCost, restHealPct } from '../../engine/run';
import type { MerchantItem, RunState } from '../../engine/types';
import { useGame } from '../store';
import { CardDetails, CardView, SupportTip } from './CardView';
import { GemIcon, Icon, NodeIcon, OrbIcon } from './icons';
import { Btn, Modal, Tip } from './kit';
import { Downside, ItemInfo, RelicInfo, Upside } from './shared';

/** Ancient intro, events, Campfires and Merchants. */
export function EventModal({ run }: { run: RunState }) {
  switch (run.phase) {
    case 'ancient_intro': return <AncientIntro run={run} />;
    case 'event': return <EventScreen run={run} />;
    case 'campfire': return <Campfire run={run} />;
    case 'merchant': return <Merchant run={run} />;
    default: return null;
  }
}

function AncientIntro({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  if (!run.ancientId) return null;
  const a = Ancients.get(run.ancientId);
  return (
    <Modal phase title={`Act ${run.act}`} width="min(980px, 96vw)">
      <div className="p-7">
        <div className="mb-6 max-w-[68ch]"><h3 className="text-[27px] font-bold text-gold">{a.name}</h3><p className="mb-3 text-ash">{a.epithet}</p><p className="text-[15.5px] leading-relaxed">{a.intro}</p></div>
        <div className="grid grid-cols-3 gap-4">
          {a.blessings.map((b) => <button key={b.id} type="button" data-blessing={b.id} className="panel flex flex-col gap-3 p-4 text-left text-[13.5px] transition-colors hover:border-gold hover:bg-slab" onClick={() => dispatch({ type: 'PICK_ANCIENT_RELIC', relicId: b.id })}><RelicInfo relic={b} /></button>)}
        </div>
      </div>
    </Modal>
  );
}

function EventScreen({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const ev = run.activeEvent;
  if (!ev) return null;
  const def = Events.get(ev.eventId);
  const allBlocked = def.options.every((o) => eventOptionBlocked(run, o));
  return (
    <Modal phase title={def.name} width="min(760px, 96vw)" footer={ev.resolved ? <Btn primary data-continue className="!px-8" onClick={() => dispatch({ type: 'LEAVE_EVENT' })}>Continue</Btn> : undefined}>
      <div className="flex flex-col gap-5 p-6">
        <p className="max-w-[66ch] text-[15.5px] leading-relaxed">{ev.resolved ? ev.outcome : def.body}</p>
        {ev.resolved && ev.notes.length > 0 && <ul className="flex flex-wrap gap-2">{ev.notes.map((n, i) => <li key={i} className="chip !text-[13px] !py-1 text-gold">{n}</li>)}</ul>}
        {!ev.resolved && def.options.map((o, i) => {
          const why = allBlocked ? null : eventOptionBlocked(run, o);
          return (
            <button key={i} type="button" data-event-option={i} disabled={why !== null} onClick={() => dispatch({ type: 'EVENT_CHOICE', optionIndex: i })} className="panel flex flex-col gap-1 p-4 text-left hover:border-gold disabled:opacity-55 disabled:hover:border-seam">
              <span className="font-display text-[15.5px] font-bold">{o.label}{why && <span className="ml-3 font-body text-[12.5px] font-normal text-[#ff958a]">{why}</span>}</span>
              <Upside>{o.upside}</Upside><Downside>{o.cost}</Downside>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function Campfire({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const setModal = useGame((s) => s.setModal);
  const fire = run.campfire;
  if (!fire) return null;
  const crafting = fire.committed === 'craft';
  const pct = restHealPct(run);
  const heal = Math.min(run.maxHp - run.hp, Math.floor((run.maxHp * pct) / 100));
  const orbs = Object.values(run.currencies).reduce((a, b) => a + b, 0);
  const quests = run.deck.filter(isQuest);
  const box = 'panel flex flex-1 basis-[230px] flex-col gap-3 p-5';
  return (
    <Modal phase title="Campfire" width="min(960px, 96vw)" footer={<Btn primary={crafting} data-leave-fire className="!px-8" onClick={() => dispatch({ type: 'CAMPFIRE_ACTION', choice: 'craft_done' })}>{crafting ? 'Finish and move on' : 'Leave without resting'}</Btn>}>
      <div className="flex flex-wrap gap-4 p-6">
        <section className={box} style={{ opacity: crafting ? 0.5 : 1 }}>
          <h3 className="flex items-center gap-2 text-[17px] font-bold text-[#ffb35a]"><NodeIcon type="campfire" />Rest</h3>
          <p className="text-ash">Heal {pct}% of Max HP <span className="num">(+{heal})</span> and refill both Flasks.</p>
          <Btn on data-rest className="mt-auto" disabled={crafting} onClick={() => dispatch({ type: 'CAMPFIRE_ACTION', choice: 'rest' })}>Rest</Btn>
        </section>
        <section className={box}>
          <h3 className="flex items-center gap-2 text-[17px] font-bold text-[#8fb8e8]"><Icon name="gem" size={22} />Craft and Socket</h3>
          <p className="text-ash">Use any of your <span className="num">{orbs}</span> orbs and refund up to <span className="num">{fire.respecsLeft}</span> Passives. Your first craft commits this fire.</p>
          <div className="mt-auto flex gap-2"><Btn on data-open-bench className="flex-1" onClick={() => setModal('bench')}>Open bench</Btn><Btn className="flex-1" onClick={() => setModal('tree')}>Respec</Btn></div>
        </section>
        <section className={box} style={{ opacity: crafting || quests.length === 0 ? 0.5 : 1 }}>
          <h3 className="flex items-center gap-2 text-[17px] font-bold text-gold"><NodeIcon type="event" />Advance a Quest</h3>
          {quests.length === 0 ? <p className="text-ash">You carry no Quest Cards.</p> : quests.map((q) => {
            const d = Cards.get(q.defId).quest!;
            return <Btn key={q.instanceId} data-quest={q.instanceId} disabled={crafting} className="!justify-between" onClick={() => dispatch({ type: 'CAMPFIRE_ACTION', choice: 'advance_quest', questCardId: q.instanceId })}><span className="text-left">{Cards.get(q.defId).name}<span className="block text-[11.5px] font-normal text-ash">{QUEST_TEXT[d.objective]}</span></span><span className="num">{q.questProgress ?? 0}/{d.required}</span></Btn>;
          })}
        </section>
      </div>
    </Modal>
  );
}

function Merchant({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const [removing, setRemoving] = useState(false);
  const shop = run.merchantState;
  if (!shop) return null;
  const cost = removalCost(run);
  const entries = shop.items.map((item, index) => ({ item, index }));
  const of = (kind: MerchantItem['kind']) => entries.filter((e) => e.item.kind === kind);
  const buy = (i: number): void => { dispatch({ type: 'MERCHANT_BUY', itemIndex: i }); };
  const tag = (m: MerchantItem) => <span className={`num flex items-center gap-1 text-[13px] font-bold ${m.sold ? 'text-dust' : run.gold >= m.price ? 'text-[#f0cf6a]' : 'text-[#ff958a]'}`}>{m.sold ? 'Sold' : <><Icon name="gold" size={14} />{m.price}</>}</span>;
  const cantBuy = (m: MerchantItem): boolean => m.sold || run.gold < m.price;
  if (removing) {
    return (
      <Modal phase title="Remove which card?" onClose={() => setRemoving(false)} width="min(1080px, 96vw)" aside={<span className="num text-[#f0cf6a]">{cost} Gold</span>}>
        <div className="flex flex-wrap gap-5 p-6">{run.deck.filter((k) => !isQuest(k)).map((k) => <button key={k.instanceId} type="button" data-cut={k.instanceId} aria-label={`Remove ${Cards.get(k.defId).name}`} className="rounded-lg text-left hover:brightness-125" onClick={() => { if (dispatch({ type: 'MERCHANT_REMOVE_CARD', cardInstanceId: k.instanceId })) setRemoving(false); }}><CardView card={k} /></button>)}</div>
      </Modal>
    );
  }
  return (
    <Modal phase title="Merchant" width="min(1120px, 96vw)" aside={<span className="num flex items-center gap-1 font-bold text-[#f0cf6a]"><Icon name="gold" size={16} />{run.gold}</span>} footer={<Btn primary data-continue className="!px-8" onClick={() => dispatch({ type: 'LEAVE_MERCHANT' })}>Leave</Btn>}>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-wrap gap-7">
          {of('card').map(({ item, index }) => item.kind === 'card' && <div key={index} className="flex flex-col items-center gap-2" style={{ opacity: item.sold ? 0.35 : 1 }}><Tip content={<CardDetails card={item.card} />}><button type="button" data-buy={index} disabled={cantBuy(item)} aria-label={`Buy ${Cards.get(item.card.defId).name}`} className="rounded-lg text-left transition-transform enabled:hover:-translate-y-1" onClick={() => buy(index)}><CardView card={item.card} /></button></Tip>{tag(item)}</div>)}
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(235px,1fr))] gap-3">
          {[...of('support'), ...of('currency'), ...of('equipment')].map(({ item, index }) => (
            <button key={index} type="button" data-buy={index} disabled={cantBuy(item)} onClick={() => buy(index)} className="panel flex items-start gap-3 p-3 text-left enabled:hover:border-gold disabled:opacity-55">
              {item.kind === 'support' && <><GemIcon id={item.supportId} size={26} /><div className="flex-1 text-[12.5px]"><SupportTip bare id={item.supportId} /></div></>}
              {item.kind === 'currency' && <><OrbIcon id={item.orb} size={28} /><span className="flex-1 text-[12.5px]"><b className="block text-[13.5px]">{CURRENCIES[item.orb].name}</b><span className="text-ash">{CURRENCIES[item.orb].description}</span></span></>}
              {item.kind === 'equipment' && <div className="flex-1 text-[12.5px]"><ItemInfo item={item.item} />{run.equipment[item.item.slot] && <div className="mt-1 text-ash">Replaces {run.equipment[item.item.slot]!.name}</div>}</div>}
              {tag(item)}
            </button>
          ))}
          <button type="button" data-remove-card disabled={shop.removalUsed || run.gold < cost || run.deck.length <= 5} onClick={() => setRemoving(true)} className="panel flex items-start gap-3 p-3 text-left enabled:hover:border-gold disabled:opacity-55">
            <Icon name="close" size={26} /><span className="flex-1 text-[12.5px]"><b className="block text-[13.5px]">Remove a card</b><span className="text-ash">Once per visit. Its Support Gems come back to you.</span></span>
            <span className={`num text-[13px] font-bold ${run.gold >= cost ? 'text-[#f0cf6a]' : 'text-[#ff958a]'}`}>{shop.removalUsed ? 'Used' : cost}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
