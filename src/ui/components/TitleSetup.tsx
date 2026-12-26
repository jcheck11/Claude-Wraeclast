import { ASCENDANCIES } from '../../content/ascendancies';
import { WaystoneMods } from '../../content';
import { CLASS_IDS, CLASSES } from '../../content/classes';
import { ascendancyUnlocked, usablePoints } from '../../engine/ascendancy';
import { archiveComplete } from '../../engine/meta';
import { draftFor, maxSelectableTier, MAX_TIER, TIERS, waystoneShardMult, WAYSTONE_COSTS, whyCannotCraftWaystone, type WaystoneCraft } from '../../engine/waystone';
import { backdropUrl } from '../art/backdrop';
import { useGame } from '../store';
import { Icon } from './icons';
import { Btn, Tip, TipText } from './kit';
import { Sprite } from './Sprite';

const CRAFTS: [WaystoneCraft, string, string][] = [
  ['alter', 'Alter', 'Reroll every Map Modifier.'], ['exalt', 'Exalt', 'Add 1 Map Modifier. +30% Shards, +25% Gold and +25% orb drops.'], ['vaal', 'Vaal', 'Add 2 Map Modifiers and seal the Waystone. Start with a corrupted 3-socket card or a Unique.'],
];

export function TitleSetup() {
  const { meta, run, setup, setSetup, startRun, continueRun, setModal, craftDraft } = useGame();
  const { classId, tier } = setup;
  const cls = CLASSES[classId];
  const draft = draftFor(meta, tier);
  const w = draft.config;
  const top = maxSelectableTier(meta);
  const earned = meta.classAscendancyPoints[classId];
  const points = usablePoints(meta, classId, tier);
  const open = ascendancyUnlocked(meta);
  const trees = ASCENDANCIES.filter((a) => a.classId === classId);
  const asc = trees.find((a) => a.id === setup.ascendancyId) ?? null;
  const spent = asc ? setup.nodes.length * 2 : 0;
  const toggle = (id: string): void => setSetup({ nodes: setup.nodes.includes(id) ? setup.nodes.filter((n) => n !== id) : [...setup.nodes, id] });
  const portrait = Math.round(Math.max(120, Math.min(270, innerHeight * 0.27)));
  const saved = run && run.phase !== 'game_over' ? run : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgba(8,7,10,.5), rgba(8,7,10,.86) 60%), url(${backdropUrl('3A')})` }}>
      <header className="flex flex-none items-end justify-between px-8 pb-3 pt-6">
        <h1 className="text-[40px] font-bold leading-none tracking-[-0.01em] text-[#f1e2bd]" style={{ textShadow: '0 2px 18px #000' }}>Wraeclast Spire</h1>
        <div className="flex items-center gap-4"><span className="num text-[12.5px] text-ash">{meta.totalRuns} {meta.totalRuns === 1 ? 'run' : 'runs'} · {meta.totalVictories} {meta.totalVictories === 1 ? 'victory' : 'victories'}{meta.bestEndlessWave > 0 && ` · best wave ${meta.bestEndlessWave}`}</span><Btn onClick={() => setModal('settings')}><Icon name="gear" size={16} />Settings</Btn></div>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[1.12fr_1fr_.72fr] items-start gap-4 overflow-auto px-8 pb-6">
        {/* Class and Ascendancy */}
        <section className="panel flex flex-col gap-4 p-5" aria-label="Class">
          <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Class">
            {CLASS_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={id === classId} data-class={id} onClick={() => setSetup({ classId: id, ascendancyId: null, nodes: [] })} className={`flex flex-col items-center rounded border-2 px-2 pb-2 pt-0 ${id === classId ? 'border-gold bg-[#2a2110]' : 'border-seam bg-crypt hover:border-[#5a5165]'}`}>
                <span className="flex w-full items-end justify-center overflow-hidden" style={{ height: portrait * 0.94 }}><Sprite id={`title-${id}`} seedId={id} spec={CLASSES[id].sprite} size={portrait} /></span>
                <span className="font-display text-[15px] font-bold" style={{ color: CLASSES[id].sprite.glow }}>{CLASSES[id].name}</span><span className="text-[11.5px] text-ash">{CLASSES[id].epithet}</span>
              </button>
            ))}
          </div>
          <div><p>{cls.description}</p><p className="num mt-1 text-[12.5px] text-ash">{cls.hp} HP{cls.es > 0 && ` · ${cls.es} ES`} · {cls.armor} Armor · {cls.spirit} Spirit{cls.maxAmmo > 0 && ` · ${cls.maxAmmo} Ammo`}</p></div>
          <div className="border-t border-seam pt-4">
            <div className="mb-2 flex items-baseline justify-between"><h2 className="text-[17px] font-bold">Ascendancy</h2><span className="num text-[12.5px] text-ash" data-asc-points={earned}>{open ? `${earned} of 8 points earned` : ''}</span></div>
            {(!open || earned === 0) && <ul className="mb-3 flex gap-2">{trees.map((a) => <li key={a.id} className="flex-1 rounded border border-seam bg-crypt px-3 py-2"><b className="flex items-center gap-2 font-display text-ash"><Icon name="lock" size={13} />{a.name}</b><span className="text-[12px] text-ash">{a.theme}</span></li>)}</ul>}
            {!open && <p className="text-ash">Clear a Tier 0 Waystone to unlock Ascendancies for later runs.</p>}
            {open && earned === 0 && <p className="text-ash">Clear Tier 0 or higher with the {cls.name} to earn its first 2 points.</p>}
            {open && earned > 0 && (
              <>
                <div className="mb-3 flex gap-2">{trees.map((a) => <Btn key={a.id} data-ascendancy={a.id} on={asc?.id === a.id} className="flex-1 !flex-col !gap-0" onClick={() => setSetup({ ascendancyId: asc?.id === a.id ? null : a.id, nodes: [] })}><span className="font-display">{a.name}</span><span className="text-[11px] font-normal text-ash">{a.theme}</span></Btn>)}</div>
                {asc && (
                  <div className="relative grid grid-cols-2 gap-2">
                    {asc.nodes.map((n) => {
                      const on = setup.nodes.includes(n.id);
                      return <button key={n.id} type="button" data-asc-node={n.id} aria-pressed={on} disabled={!on && spent + n.cost > earned} onClick={() => toggle(n.id)} className={`rounded border-2 p-2.5 text-left text-[12.5px] disabled:opacity-50 ${on ? 'border-gold bg-[#33290f]' : 'border-seam bg-crypt enabled:hover:border-[#5a5165]'}`}><b className={on ? 'text-[#ffe2a3]' : ''}>{n.name}</b><span className="block text-ash">{n.description}</span></button>;
                    })}
                  </div>
                )}
                <p className="mt-2 text-[12.5px] text-ash">{asc ? <span className="num">{spent}/{earned} points used. </span> : 'Pick one. '}{points === 0 && <span className="text-[#ffb08a]">Tier 0 is always played without an Ascendancy. Choose Tier 1 or higher to use it.</span>}</p>
              </>
            )}
          </div>
        </section>

        {/* Waystone */}
        <section className="panel flex flex-col gap-4 p-5" aria-label="Waystone">
          <h2 className="text-[17px] font-bold">Waystone</h2>
          <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Waystone Tier">
            {TIERS.map((_, t) => <button key={t} type="button" role="radio" aria-checked={t === tier} aria-label={`Tier ${t}${t > top ? ', locked' : ''}`} data-tier={t} disabled={t > top} onClick={() => setSetup({ tier: t })} className={`num grid h-[36px] place-items-center rounded border text-[14px] font-bold ${t === tier ? 'border-gold bg-gold text-black' : t > top ? 'border-[#2a2630] bg-crypt text-[#6b6470]' : 'border-seam bg-slab hover:border-gold'}`}>{t > top ? <Icon name="lock" size={13} /> : t}</button>)}
          </div>
          <dl className="grid grid-cols-3 gap-3">
            {[['Enemy HP', TIERS[tier].hpMult, '#ff958a'], ['Enemy damage', TIERS[tier].damageMult, '#ff958a'], ['Atlas Shards', waystoneShardMult(w), '#8fdc98']].map(([l, v, c]) => <div key={l as string}><dt className="text-[12px] text-ash">{l}</dt><dd className="num text-[20px] font-bold" style={{ color: c as string }}>x{(v as number).toFixed(2)}</dd></div>)}
          </dl>
          <div className="flex min-h-[132px] flex-1 flex-col gap-1.5 overflow-auto">
            {w.modifierIds.length === 0 && <p className="text-ash">{tier === 0 ? 'Tier 0 carries no Map Modifiers.' : 'No Map Modifiers.'}</p>}
            {w.modifierIds.map((id) => { const m = WaystoneMods.get(id); return <div key={id} className="flex items-baseline justify-between gap-3 rounded bg-crypt px-3 py-1.5" data-map-mod={id}><span><b className="text-[#ffb0a4]">{m.name}</b> <span className="text-[13px] text-ash">{m.description}</span></span><span className="num whitespace-nowrap text-[12px] font-bold text-[#8fdc98]">+{m.shardBonus}%</span></div>; })}
            {(w.exalted || w.corrupted) && <p className="text-[13px] text-gold">{[w.exalted && 'Exalted: +30% Shards.', w.corrupted && `Corrupted: you start with ${w.startingBonus === 'unique_gear' ? 'a Unique item' : 'a corrupted 3-socket card'}.`].filter(Boolean).join(' ')}</p>}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between text-[13px]"><span className="font-semibold">Craft the Waystone</span><span className="num flex items-center gap-1 font-bold text-veil" data-shards={meta.atlasShards}><Icon name="shard" size={14} />{meta.atlasShards}</span></div>
            <div className="flex gap-2">{CRAFTS.map(([id, label, text]) => { const why = whyCannotCraftWaystone(meta, draft, id); return <Tip key={id} className="flex flex-1" content={<TipText title={label}>{text}{why && <span className="block text-[#ff958a]">{why}.</span>}</TipText>}><Btn data-craft={id} className="w-full" disabled={why !== null} onClick={() => craftDraft(id)}>{label}<span className="num text-[11.5px] text-veil">{WAYSTONE_COSTS[id]}</span></Btn></Tip>; })}</div>
          </div>
        </section>

        {/* Run */}
        <section className="flex flex-col gap-4" aria-label="Run">
          <div className="panel flex flex-col gap-3 p-5">
            <label className="flex flex-col gap-1.5"><span className="font-semibold">Seed</span><input data-seed className="field num" value={setup.seed} maxLength={24} placeholder="Random" onChange={(e) => setSetup({ seed: e.target.value })} /></label>
            <Btn primary data-start className="!min-h-[56px] !text-[19px]" onClick={startRun}>{tier === 0 ? 'Start Run' : `Start Tier ${tier} Run`}</Btn>
            {saved && <p className="text-[12.5px] text-[#ffb08a]">Starting a new run ends the saved one and banks its Atlas Shards.</p>}
          </div>
          {saved && (
            <div className="panel flex flex-col gap-3 p-5" style={{ borderColor: '#d0a448' }}>
              <div><h2 className="font-bold">Saved run</h2><p className="text-[13px] text-ash">{CLASSES[saved.classId].name}, Tier {saved.waystone.tier}, Act {saved.act}, floor {saved.floor}. <span className="num">{saved.hp}/{saved.maxHp} HP</span></p></div>
              <Btn on data-continue-run onClick={continueRun}>Continue</Btn>
            </div>
          )}
          <button type="button" data-archive-open className="panel flex items-center gap-3 p-5 text-left hover:border-gold" onClick={() => setModal('archive')}><span className="text-veil"><Icon name="shard" size={26} /></span><span><b className="font-display text-[15.5px]">Atlas Archive</b><span className="block text-[13px] text-ash">{archiveComplete(meta) ? 'Every page is open.' : 'Spend Atlas Shards on permanent unlocks.'}</span></span></button>
          <p className="px-1 text-[12.5px] text-ash">Highest tier cleared: <span className="num" data-highest={meta.highestTierCleared}>{meta.highestTierCleared < 0 ? 'none yet' : meta.highestTierCleared}</span>{top < MAX_TIER && `. Clear Tier ${top} to open Tier ${top + 1}.`}</p>
        </section>
      </div>
    </div>
  );
}
