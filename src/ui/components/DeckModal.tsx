import { useState } from 'react';
import { Cards, Relics } from '../../content';
import type { RunState } from '../../engine/types';
import { useGame } from '../store';
import { CardDetails, CardView } from './CardView';
import { Btn, Modal, Tip } from './kit';
import { ItemInfo, RelicInfo } from './shared';

const SORTS = { cost: 'Cost', name: 'Name', added: 'Order found' } as const;
export function DeckModal({ run }: { run: RunState }) {
  const setModal = useGame((s) => s.setModal);
  const [sort, setSort] = useState<keyof typeof SORTS>('cost');
  const deck = [...run.deck].sort((a, b) => {
    const [x, y] = [Cards.get(a.defId), Cards.get(b.defId)];
    return sort === 'cost' ? x.cost - y.cost || x.name.localeCompare(y.name) : sort === 'name' ? x.name.localeCompare(y.name) : 0;
  });
  return (
    <Modal title={`Deck (${run.deck.length})`} onClose={() => setModal(null)} height="min(800px, 94vh)" aside={<div className="flex gap-1">{(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => <Btn key={k} on={sort === k} className="!min-h-[28px] !px-3" onClick={() => setSort(k)}>{SORTS[k]}</Btn>)}</div>}>
      <div className="grid grid-cols-[1fr_290px] gap-6 p-6">
        <div className="flex flex-wrap content-start gap-5">{deck.map((c) => <Tip key={c.instanceId} content={<CardDetails card={c} />}><CardView card={c} /></Tip>)}</div>
        <div className="flex flex-col gap-3 text-[13px]">
          <h3 className="font-bold">Equipment</h3>
          {Object.values(run.equipment).map((e) => e && <div key={e.instanceId} className="panel p-3"><ItemInfo item={e} /></div>)}
          {run.relicIds.length > 0 && <h3 className="mt-2 font-bold">Blessings and relics</h3>}
          {run.relicIds.map((id) => <div key={id} className="panel p-3"><RelicInfo relic={Relics.get(id)} /></div>)}
        </div>
      </div>
    </Modal>
  );
}
