import type { ReactNode } from 'react';
import { Items, WaystoneMods } from '../../content';
import { corruptionText } from '../../engine/crafting';
import { affixLines } from '../../engine/describe';
import type { EquipmentItem, RelicDef, RunState, WaystoneConfig } from '../../engine/types';
import { tierScaling, waystoneShardMult } from '../../engine/waystone';
import { RARITY_TEXT } from './CardView';

export const SLOT_NAME = { weapon: 'Weapon', armor: 'Armor', amulet: 'Amulet', ring: 'Ring', life_flask: 'Life Flask', utility_flask: 'Utility Flask' } as const;

export function ItemInfo({ item }: { item: EquipmentItem }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="font-display font-bold" style={{ color: RARITY_TEXT[item.rarity] }}>{item.name}</div>
      <div className="text-[12px] text-ash">{item.rarity} {SLOT_NAME[item.slot]}{item.maxCharges !== undefined && <span className="num"> · {item.charges}/{item.maxCharges} charges, {item.chargesPerUse} per use</span>}</div>
      <div>{Items.get(item.defId).description}</div>
      {affixLines(item).map((l) => <div key={l} className="text-[#8fb8e8]">{l}</div>)}
      {item.corruption && <div className="text-[#ff7a6a]">Corrupted. {corruptionText(item.corruption, 'gear')}</div>}
    </div>
  );
}

export const Upside = ({ children }: { children: ReactNode }) => <div className="flex gap-2 text-[#8fdc98]"><span aria-hidden="true" className="num font-bold">+</span><span>{children}</span></div>;
export const Downside = ({ children }: { children: ReactNode }) => <div className="flex gap-2 text-[#ff958a]"><span aria-hidden="true" className="num font-bold">−</span><span>{children}</span></div>;
export const RelicInfo = ({ relic }: { relic: RelicDef }) => (
  <div className="flex flex-col gap-1"><div className="font-display font-bold text-gold">{relic.name}</div><Upside>{relic.upside}</Upside>{relic.downside && <Downside>{relic.downside}</Downside>}</div>
);

export function WaystoneInfo({ w }: { w: WaystoneConfig }) {
  const t = tierScaling(w.tier);
  return (
    <div className="flex flex-col gap-1">
      <div className="font-display font-bold text-gold">Waystone Tier {w.tier}{w.corrupted ? ' (Corrupted)' : ''}</div>
      <div className="num text-[12px]">Enemy HP x{t.hpMult.toFixed(2)} · Damage x{t.damageMult.toFixed(2)} · Shards x{waystoneShardMult(w).toFixed(2)}</div>
      {w.modifierIds.map((id) => { const m = WaystoneMods.get(id); return <div key={id}><b className="text-[#ff958a]">{m.name}.</b> {m.description}</div>; })}
      {w.modifierIds.length === 0 && <div className="text-ash">No Map Modifiers.</div>}
    </div>
  );
}

/** Refreshes on Weapon Set or build changes because it is derived from the live run. */
export const biomeKey = (run: RunState): '1A' | '1B' | '2A' | '2B' | '3A' | '3B' => `${run.act}${run.biomeVariant}`;
