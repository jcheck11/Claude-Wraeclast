import { Ascendancies, AscendancyNodes, Relics } from '../../content';
import { CLASSES } from '../../content/classes';
import { CURRENCIES, CURRENCY_IDS } from '../../engine/crafting';
import { deriveStats, reservedSpirit } from '../../engine/stats';
import type { RunState } from '../../engine/types';
import { useGame, type ModalId, type Speed } from '../store';
import { Icon, OrbIcon } from './icons';
import { Bar, Tip, TipText } from './kit';
import { RelicInfo, WaystoneInfo } from './shared';

const NAV: [Exclude<ModalId, null | 'archive'>, string, string, 'tree' | 'gem' | 'deck' | 'gear'][] = [['tree', 'Passives', 'T', 'tree'], ['bench', 'Gems & Craft', 'G', 'gem'], ['deck', 'Deck', 'D', 'deck'], ['settings', 'Settings', 'Esc', 'gear']];

export function SpeedToggle() {
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const options: [Speed, string][] = [[1, '1x'], [2, '2x'], ['instant', 'Instant']];
  return (
    <div className="flex overflow-hidden rounded border border-seam" role="group" aria-label="Game speed">
      {options.map(([v, label]) => <button key={label} type="button" aria-pressed={speed === v} onClick={() => setSpeed(v)} className={`num px-2 py-1 text-[11px] font-bold ${speed === v ? 'bg-gold text-black' : 'bg-crypt text-ash hover:text-bone'}`}>{label}</button>)}
    </div>
  );
}

export function TopHud({ run }: { run: RunState }) {
  const setModal = useGame((s) => s.setModal);
  const modal = useGame((s) => s.modal);
  const cls = CLASSES[run.classId];
  const asc = run.ascendancyId ? Ascendancies.get(run.ascendancyId) : null;
  const es = run.combat ? { now: run.combat.player.energyShield, max: run.combat.player.maxEnergyShield } : (() => { const m = deriveStats(run, 1).maxEs; return { now: m, max: m }; })();
  const points = run.passiveTree.unspentPoints;
  return (
    <header className="z-30 flex h-[54px] flex-none items-center gap-3 border-b border-seam bg-crypt px-3 text-[12.5px]">
      <Tip content={<div className="flex flex-col gap-1"><TipText title={asc ? `${asc.name} (${cls.name})` : cls.name}>{asc ? asc.theme : cls.description}</TipText>{run.allocatedAscendancyNodes.map((n) => <div key={n}><b className="text-gold">{AscendancyNodes.get(n).name}.</b> {AscendancyNodes.get(n).description}</div>)}</div>}>
        <div className="whitespace-nowrap leading-tight" tabIndex={0}><div data-hero={asc?.id ?? run.classId} className="font-display text-[15px] font-bold" style={{ color: cls.sprite.glow }}>{asc?.name ?? cls.name}</div><div className="num text-[11px] text-ash">{run.endlessWave > 0 ? `Endless Wave ${run.endlessWave}` : `Act ${run.act} · Floor ${run.floor}`}</div></div>
      </Tip>
      <div className="w-[150px] flex-none max-[1150px]:w-[110px]"><Bar title="Health" value={run.hp} max={run.maxHp} height={es.max > 0 ? 15 : 20} color="linear-gradient(180deg,#cf4a42,#7e1d1c)" label={`${run.hp} / ${run.maxHp}`} />{es.max > 0 && <div className="mt-[2px]"><Bar title="Energy Shield" value={es.now} max={es.max} height={13} color="linear-gradient(180deg,#76bde8,#2b5f86)" label={`${es.now} / ${es.max}`} /></div>}</div>
      <Tip content={<TipText title="Gold">Spend it at Merchants.</TipText>}><span className="num flex items-center gap-1 font-bold text-[#f0cf6a]" tabIndex={0}><Icon name="gold" size={16} />{run.gold}</span></Tip>
      <div className="flex items-center gap-1">
        {CURRENCY_IDS.map((id) => (
          <Tip key={id} content={<TipText title={CURRENCIES[id].name}>{CURRENCIES[id].description} Used at Campfires.</TipText>}>
            <span tabIndex={0} aria-label={`${CURRENCIES[id].name}: ${run.currencies[id]}`} className={`num flex items-center gap-0.5 text-[12px] font-bold ${run.currencies[id] > 0 ? 'text-bone' : 'text-dust opacity-60 max-[1150px]:hidden'}`}><OrbIcon id={id} size={18} />{run.currencies[id]}</span>
          </Tip>
        ))}
      </div>
      <Tip content={<WaystoneInfo w={run.waystone} />}>
        <span tabIndex={0} className="flex items-center gap-1"><span className="chip num border-gold/60 text-gold">T{run.waystone.tier}</span>{run.waystone.modifierIds.length > 0 && <span className="chip num text-[#ff958a]">{run.waystone.modifierIds.length} mods</span>}</span>
      </Tip>
      <div className="flex min-w-0 items-center gap-1 overflow-hidden">
        {run.relicIds.map((id) => <Tip key={id} content={<RelicInfo relic={Relics.get(id)} />}><span tabIndex={0} aria-label={Relics.get(id).name} className="grid size-[24px] place-items-center rounded-full border border-gold/70 bg-[#2a2010] font-display text-[11px] font-bold text-gold">{Relics.get(id).name.replace(/^The /, '')[0]}</span></Tip>)}
      </div>
      <div className="ml-auto flex flex-none items-center gap-2">
        <Tip content={<TipText title="Spirit">{reservedSpirit(run)} of {run.maxSpirit} Spirit reserved by active Spirit Skills.</TipText>}><span tabIndex={0} className="chip num text-doom">{reservedSpirit(run)}/{run.maxSpirit} Spirit</span></Tip>
        <SpeedToggle />
        <nav className="flex gap-1">
          {NAV.map(([id, label, key, icon]) => (
            <Tip key={id} content={`${label} (${key})`}>
              <button type="button" aria-label={label} aria-keyshortcuts={key === 'Esc' ? 'Escape' : key} aria-pressed={modal === id} onClick={() => setModal(modal === id ? null : id)} className={`btn relative !min-h-[34px] !px-2 ${modal === id ? 'btn-on' : ''}`}>
                <Icon name={icon} /><span className="num text-[10px] text-ash max-[1150px]:hidden">{key}</span>
                {id === 'tree' && points > 0 && <span className="num absolute -right-1 -top-1.5 rounded-full bg-gold px-1.5 text-[10px] font-bold text-black">{points}</span>}
              </button>
            </Tip>
          ))}
        </nav>
      </div>
    </header>
  );
}
