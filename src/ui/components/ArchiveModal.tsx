import { ARCHIVE } from '../../content/archive';
import { whyCannotUnlock } from '../../engine/meta';
import { useGame } from '../store';
import { Icon } from './icons';
import { Btn, Modal } from './kit';

const GROUPS = [['biome', 'Alternate biomes'], ['pool', 'Expanded pools'], ['satchel', 'Currency satchels'], ['respec', 'Respec wells']] as const;
export function ArchiveModal() {
  const meta = useGame((s) => s.meta);
  const unlock = useGame((s) => s.unlock);
  const setModal = useGame((s) => s.setModal);
  return (
    <Modal title="Atlas Archive" onClose={() => setModal(null)} width="min(940px, 96vw)" aside={<span className="num flex items-center gap-1.5 font-bold text-veil" data-shards={meta.atlasShards}><Icon name="shard" size={16} />{meta.atlasShards} Atlas Shards</span>}>
      <div className="flex flex-col gap-5 p-6">
        <p className="max-w-[70ch] text-ash">Permanent, optional unlocks. Every run earns Atlas Shards, including the ones you lose.</p>
        {GROUPS.map(([g, title]) => (
          <section key={g}>
            <h3 className="mb-2 font-bold">{title}</h3>
            <div className="grid grid-cols-3 gap-3">
              {ARCHIVE.filter((a) => a.group === g).map((a) => {
                const why = whyCannotUnlock(meta, a.id);
                const owned = meta.unlockedArchiveIds.includes(a.id);
                return (
                  <div key={a.id} className="panel flex flex-col gap-2 p-4" style={owned ? { borderColor: '#d0a448' } : undefined}>
                    <b>{a.name}</b><p className="text-[13px] text-ash">{a.description}</p>
                    {owned ? <span className="mt-auto flex min-h-[34px] items-center gap-2 font-semibold text-gold"><Icon name="check" size={16} />Unlocked</span> : <Btn className="mt-auto" data-archive={a.id} on={why === null} disabled={why !== null} onClick={() => unlock(a.id)}><Icon name={why ? 'lock' : 'shard'} size={14} />{why ?? `Unlock for ${a.cost}`}</Btn>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}
