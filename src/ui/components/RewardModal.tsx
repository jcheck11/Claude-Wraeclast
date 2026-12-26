import { useState } from 'react';
import { Relics, Spirits, Supports } from '../../content';
import { CURRENCIES } from '../../engine/crafting';
import type { RunState } from '../../engine/types';
import { useGame } from '../store';
import { CardDetails, CardView, SupportTip } from './CardView';
import { GemIcon, Icon, OrbIcon } from './icons';
import { Btn, Confirm, Modal, Tip } from './kit';
import { ItemInfo, RelicInfo, SLOT_NAME } from './shared';

const TITLE = { combat: 'Spoils of Battle', elite: 'Elite Slain', boss: 'Act Boss Defeated', treasure: 'Treasure', waystone: 'Waystone Cache' } as const;

export function RewardModal({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const [leaving, setLeaving] = useState(false);
  const r = run.pendingReward;
  if (!r) return null;
  const picks = r.cardChoices.length + r.supportChoices.length;
  const loose = picks > 0 || r.equipment !== null || r.relicChoices.length > 0;
  const worn = r.equipment ? run.equipment[r.equipment.slot] : undefined;
  const leave = (): void => { setLeaving(false); dispatch({ type: 'FINISH_REWARD' }); };
  return (
    <Modal phase title={TITLE[r.source]} width="min(1080px, 96vw)" footer={<Btn primary data-continue className="!px-8" onClick={() => (loose ? setLeaving(true) : leave())}>{r.source === 'boss' && run.endlessWave === 0 ? 'Climb to the next Act' : 'Continue'}</Btn>}>
      <div className="flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center gap-3 text-[14px]">
          {r.gold > 0 && <span className="num flex items-center gap-1.5 font-bold text-[#f0cf6a]"><Icon name="gold" />+{r.gold} Gold</span>}
          {r.currencies.map((id, i) => <span key={i} className="flex items-center gap-1.5 font-semibold"><OrbIcon id={id} />{CURRENCIES[id].name}</span>)}
          {r.passivePointsGained > 0 && <button type="button" className="btn btn-on !min-h-[28px] !py-0" onClick={() => useGame.getState().setModal('tree')}><Icon name="tree" size={15} />+{r.passivePointsGained} Passive Point{r.passivePointsGained > 1 ? 's' : ''}: allocate</button>}
          {r.spiritUnlocked && <span className="font-semibold text-doom">New Spirit Skill: {Spirits.get(r.spiritUnlocked).name}</span>}
          {r.questNotices.map((q) => <span key={q} className="font-semibold text-gold">{q}</span>)}
        </div>
        {picks > 0 && (
          <section>
            <h3 className="mb-4 font-bold">Take one card or one Support Gem</h3>
            <div className="flex flex-wrap items-center gap-6 pl-2">
              {r.cardChoices.map((c) => (
                <Tip key={c.instanceId} content={<CardDetails card={c} />}>
                  <button type="button" data-reward-card={c.instanceId} aria-label="Take this card" className="rounded-lg text-left transition-transform hover:-translate-y-1.5 hover:scale-[1.04]" onClick={() => dispatch({ type: 'CLAIM_REWARD', kind: 'card', id: c.instanceId })}><CardView card={c} /></button>
                </Tip>
              ))}
              <div className="flex flex-col gap-3">
                {r.supportChoices.map((id) => (
                  <Tip key={id} content={<SupportTip id={id} />}>
                    <button type="button" data-reward-gem={id} className="panel flex w-[250px] items-start gap-3 p-3 text-left hover:border-gold" onClick={() => dispatch({ type: 'CLAIM_REWARD', kind: 'support', id })}><GemIcon id={id} size={30} /><span><b className="block">{Supports.get(id).name}</b><span className="text-[12.5px] text-ash">{Supports.get(id).description}</span></span></button>
                  </Tip>
                ))}
              </div>
            </div>
          </section>
        )}
        {(r.equipment || r.relicChoices.length > 0) && (
          <section className="flex flex-wrap gap-4">
            {r.equipment && (
              <div className="panel flex w-[330px] flex-col gap-3 p-4">
                <ItemInfo item={r.equipment} />
                {worn && <div className="border-t border-seam pt-2 text-[12.5px] text-ash"><div className="mb-1 font-semibold">Replaces your {SLOT_NAME[r.equipment.slot]} (+12 Gold)</div><ItemInfo item={worn} /></div>}
                <Btn on data-reward-equip className="mt-auto" onClick={() => dispatch({ type: 'CLAIM_REWARD', kind: 'equipment' })}>Equip</Btn>
              </div>
            )}
            {r.equipment && r.relicChoices.length > 0 && <div className="self-center font-display text-ash">or</div>}
            {r.relicChoices.map((id) => <div key={id} className="panel flex w-[330px] flex-col gap-3 p-4"><RelicInfo relic={Relics.get(id)} /><Btn on data-reward-relic={id} className="mt-auto" onClick={() => dispatch({ type: 'CLAIM_REWARD', kind: 'relic', id })}>Accept the Blessing</Btn></div>)}
          </section>
        )}
        {!loose && <p className="text-ash">Everything has been collected.</p>}
      </div>
      {leaving && <Confirm danger={false} title="Leave loot behind?" body="Gold and orbs are collected for you. Anything you have not picked is lost." yes="Leave it" onYes={leave} onNo={() => setLeaving(false)} />}
    </Modal>
  );
}
