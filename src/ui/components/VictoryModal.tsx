import { CLASSES } from '../../content/classes';
import { nextRank } from '../../engine/ascendancy';
import { runShards } from '../../engine/meta';
import { completedWaves } from '../../engine/run';
import { MAX_TIER } from '../../engine/waystone';
import type { RunState } from '../../engine/types';
import { useGame } from '../store';
import { Icon } from './icons';
import { Btn, Modal } from './kit';

const Stat = ({ label, value }: { label: string; value: string | number }) => <div><dt className="text-[12.5px] text-ash">{label}</dt><dd className="num text-[22px] font-bold">{value}</dd></div>;

/** Victory, defeat and the pause between Endless waves. */
export function VictoryModal({ run }: { run: RunState }) {
  const dispatch = useGame((s) => s.dispatch);
  const leave = useGame((s) => s.leaveFinishedRun);
  const result = useGame((s) => s.lastResult);
  const meta = useGame((s) => s.meta);
  const { phase } = run;
  const won = phase === 'victory';
  const between = phase === 'endless_choice';
  const tier = run.waystone.tier;
  const next = Math.min(MAX_TIER, tier + 1);
  const title = won ? 'The Spire Yields' : between ? `Wave ${run.endlessWave} Cleared` : run.victoryClaimed ? 'The Delve Ends' : run.hp > 0 ? 'Run Ended' : 'You Have Fallen';
  const { before, after } = result ?? { before: meta, after: meta };
  const newTier = after.highestTierCleared > before.highestTierCleared;
  const rank = after.classAscendancyPoints[run.classId];
  const newRank = rank > before.classAscendancyPoints[run.classId];
  const goal = nextRank(rank);
  const cls = CLASSES[run.classId].name;
  return (
    <Modal phase title={title} width="min(720px, 96vw)" footer={
      <div className="flex w-full flex-wrap justify-between gap-3">
        {won || between ? <Btn data-endless onClick={() => dispatch({ type: 'ENTER_ENDLESS_WAVE' })}>{between ? `Enter wave ${run.endlessWave + 1}` : 'Continue into Endless Waves'}</Btn> : <span />}
        <span className="flex gap-3">
          <Btn data-leave-run onClick={() => leave(tier)}>Return to title</Btn>
          {won || between || run.victoryClaimed ? tier < MAX_TIER && <Btn primary data-next-tier onClick={() => leave(next)}>Prepare a Tier {next} run</Btn> : <Btn primary onClick={() => leave(tier)}>Try again</Btn>}
        </span>
      </div>}>
      <div className="flex flex-col gap-6 p-7" data-result={phase}>
        <p className="max-w-[60ch] text-[15.5px]">{won ? `Your ${cls} broke the Act 3 boss at Waystone Tier ${tier}.` : between ? 'Heal 25% of your Max HP and go deeper, or walk away with what you have.' : run.victoryClaimed ? 'Your victory stands. The waves took the rest.' : `Your ${cls} reached Act ${run.act}, floor ${run.floor}.`}</p>
        <dl className="grid grid-cols-4 gap-x-6 gap-y-4">
          <Stat label="Floors cleared" value={run.stats.floorsCleared} /><Stat label="Elites slain" value={run.stats.elitesSlain} /><Stat label="Bosses slain" value={run.stats.bossesSlain} /><Stat label="Cards played" value={run.stats.cardsPlayed} />
          <Stat label="Damage dealt" value={Math.round(run.stats.totalDamageDealt).toLocaleString('en-US')} /><Stat label="Cards in deck" value={run.deck.length} /><Stat label="Passives" value={run.passiveTree.allocatedShared.length - 1 + run.passiveTree.allocatedSet1.length + run.passiveTree.allocatedSet2.length} />
          {run.endlessWave > 0 && <Stat label="Waves cleared" value={completedWaves(run)} />}
        </dl>
        <div className="panel flex items-center gap-4 p-4"><span className="text-veil"><Icon name="shard" size={30} /></span><div><div className="num text-[22px] font-bold text-veil" data-shards-earned>+{runShards(run, run.victoryClaimed)}</div><div className="text-[13px] text-ash">Atlas Shards from this run. You now have <span className="num" data-shards-total>{meta.atlasShards}</span>.</div></div></div>
        {(newTier || newRank) && (
          <ul className="flex flex-col gap-2 text-[15px] font-semibold text-gold">
            {newTier && after.highestTierCleared < MAX_TIER && <li className="flex items-center gap-2"><Icon name="check" />Waystone Tier {after.highestTierCleared + 1} unlocked</li>}
            {newRank && <li className="flex items-center gap-2"><Icon name="check" />{cls} rises to {rank} Ascendancy Points{before.highestTierCleared < 0 ? '. Ascendancies are now open' : ''}</li>}
          </ul>
        )}
        {(won || between) && goal && <p className="text-[13px] text-ash">Next Ascendancy rank for {cls}: clear Tier {goal.tier} for {goal.points} points.</p>}
      </div>
    </Modal>
  );
}
