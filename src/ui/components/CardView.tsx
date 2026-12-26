import type { ReactNode } from 'react';
import { AFFLICTIONS } from '../../engine/combat';
import { Cards, Supports } from '../../content';
import { cardTags } from '../../engine/cards';
import { affixLines, cardGlossary, cardLines, corruptionLine, supportLine } from '../../engine/describe';
import type { CardInstance, CombatCard, Rarity } from '../../engine/types';
import { hashString, mulberry32 } from '../../engine/rng';
import { cardArtUrl } from '../art/cardArt';
import { EmptySocket, GemIcon } from './icons';

export const CARD_W = 172;
export const CARD_H = 252;
export const RARITY_HEX: Record<Rarity, string> = { Normal: '#5c5852', Magic: '#3b6ea5', Rare: '#c99a3b', Unique: '#b85d2b' };
/** Lighter steps of the rarity colours, readable as text on dark. */
export const RARITY_TEXT: Record<Rarity, string> = { Normal: '#cfc8bb', Magic: '#8fb8e8', Rare: '#f0cc6a', Unique: '#eb9a62' };

const isCombat = (c: CardInstance | CombatCard): c is CombatCard => 'afflictions' in c;

/** Jagged crimson crack, deterministic per card. */
function fracture(id: string, corner: 'top' | 'bottom'): string {
  const rand = mulberry32(hashString(`${id}|${corner}`));
  const sign = corner === 'top' ? 1 : -1;
  let x = corner === 'top' ? 2 : CARD_W - 2;
  let y = corner === 'top' ? 58 : CARD_H - 58;
  let d = `M${x} ${y}`;
  while (corner === 'top' ? y > 3 : y < CARD_H - 3) {
    x += sign * (3 + rand() * 13);
    y -= sign * (4 + rand() * 11);
    d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    if (rand() < 0.45) d += ` l${(sign * (5 + rand() * 12)).toFixed(1)} ${(sign * (3 + rand() * 8)).toFixed(1)} M${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

interface Props {
  card: CardInstance | CombatCard;
  cost?: { energy: number; hp: number; ammo: number };
  /** Shown under the art, e.g. the resolved damage for the current target. */
  live?: ReactNode;
  dimmed?: boolean;
  selected?: boolean;
  onSocket?: (index: number) => void;
}

/** The gothic card shell: SVG frame, procedural art, sockets, corruption and affliction overlays. */
export function CardView({ card, cost, live, dimmed, selected, onSocket }: Props) {
  const def = Cards.get(card.defId);
  const tags = cardTags(card);
  const lines = cardLines(card);
  const edge = RARITY_HEX[card.rarity];
  const afflictions = isCombat(card) ? card.afflictions : [];
  const energy = cost?.energy ?? def.cost;
  const cheaper = energy < def.cost;
  const dearer = energy > def.cost;
  const chars = lines.join(' ').length + lines.length * 8;
  const textSize = chars > 175 ? 9.5 : chars > 125 ? 10.25 : 11;
  const sockets = Array.from({ length: card.maxSockets }, (_, i) => card.socketedSupportIds[i]);
  const unplayable = def.keywords?.includes('Unplayable');
  return (
    <div className="relative select-none text-left" data-card={card.defId} style={{ width: CARD_W, height: CARD_H, filter: dimmed ? 'brightness(.55) saturate(.6)' : undefined }}>
      <svg width={CARD_W} height={CARD_H} className="absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id={`fr-${card.rarity}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset=".35" stopColor={edge} /><stop offset=".7" stopColor={edge} /><stop offset="1" stopColor="#000" stopOpacity=".45" /></linearGradient>
        </defs>
        <path d={`M12 1H${CARD_W - 12}L${CARD_W - 1} 12V${CARD_H - 12}L${CARD_W - 12} ${CARD_H - 1}H12L1 ${CARD_H - 12}V12Z`} fill="#17141b" stroke={selected ? '#ffe2a3' : edge} strokeWidth="2" />
        <path d={`M13 3H${CARD_W - 13}L${CARD_W - 3} 13V${CARD_H - 13}L${CARD_W - 13} ${CARD_H - 3}H13L3 ${CARD_H - 13}V13Z`} fill="none" stroke={`url(#fr-${card.rarity})`} strokeWidth="3" />
        {[[12, 12, 1, 1], [CARD_W - 12, 12, -1, 1], [12, CARD_H - 12, 1, -1], [CARD_W - 12, CARD_H - 12, -1, -1]].map(([x, y, sx, sy], i) => (
          <path key={i} transform={`translate(${x} ${y}) scale(${sx} ${sy})`} d="M-7 9 L-7 -1 L-1 -7 L9 -7 L4 -2 L-2 4 Z" fill={edge} stroke="#0b0a0d" />
        ))}
      </svg>
      <div className="absolute left-[9px] right-[9px] top-[7px] flex h-[26px] items-center justify-center pl-6 pr-2 text-center font-display font-bold leading-[1.05]" style={{ color: RARITY_TEXT[card.rarity], fontSize: def.name.length > 19 ? 10 : def.name.length > 14 ? 11.5 : 12.5 }}>{def.name}</div>
      <div className="absolute left-[9px] top-[34px] h-[86px] w-[154px] border border-black bg-cover bg-center" style={{ backgroundImage: `url(${cardArtUrl(def.id, def.tags)})` }} />
      {live && <div className="num absolute left-[9px] top-[101px] flex h-[19px] w-[154px] items-center justify-center gap-2 bg-black/75 text-[11px] font-bold">{live}</div>}
      <div className="absolute inset-x-[9px] top-[122px] truncate text-center font-semibold text-ash" style={{ fontSize: tags.join().length > 28 ? 8 : 9.5 }}>{tags.length > 0 ? tags.filter((t) => t !== 'Ammo' || !def.ammoCost).join(' · ') : def.tier}</div>
      <div className="absolute left-[11px] top-[138px] flex h-[104px] flex-col justify-center gap-[2px] text-center leading-[1.24] text-bone" style={{ fontSize: textSize, right: sockets.length > 0 ? 21 : 11 }}>
        {lines.map((l, i) => <div key={i} className={/^(Innate|Retain|Exhaust|Unplayable)/.test(l) ? 'font-semibold text-gold' : undefined}>{l}</div>)}
        {(card.affixes.length > 0 || card.corruption) && <div className="num text-[9px] font-bold" style={{ color: card.corruption ? '#ff7a6a' : RARITY_TEXT[card.rarity] }}>{[card.affixes.length > 0 ? `${card.affixes.length} Affix${card.affixes.length > 1 ? 'es' : ''}` : '', card.corruption ? 'Corrupted' : ''].filter(Boolean).join(' · ')}</div>}
      </div>
      {/* Costs */}
      {!unplayable && (
        <div className="absolute -left-[7px] -top-[7px] grid size-[35px] place-items-center rounded-full border-2 border-black text-[18px] font-bold" style={{ background: cost && cost.hp > 0 ? 'radial-gradient(circle at 35% 30%, #ff8d7a, #7c1414)' : 'radial-gradient(circle at 35% 30%, #ffd98a, #8a4a12)', boxShadow: '0 0 0 1px #d0a448' }}>
          <span className="num leading-none" style={{ color: cheaper ? '#0c4a1c' : dearer ? '#8a0d0d' : '#1a0d05', textShadow: '0 1px 0 rgba(255,255,255,.4)' }}>{cost && cost.hp > 0 ? cost.hp : energy}</span>
        </div>
      )}
      {(def.ammoCost ?? 0) > 0 && <div className="num absolute -left-[5px] top-[31px] rounded border border-black bg-[#2b4d40] px-[5px] py-[1px] text-[10px] font-bold text-[#c8ffe4]">{def.ammoCost} Ammo</div>}
      {def.weaponSet && <div className="absolute right-[9px] top-[34px] border border-black bg-[#241f2c]/90 px-1 text-[9.5px] font-bold text-gold">Set {def.weaponSet === 1 ? 'I' : 'II'}</div>}
      {isCombat(card) && card.cooldown > 0 && <div className="num absolute left-1/2 top-[56px] -translate-x-1/2 rounded bg-black/85 px-3 py-1 text-[15px] font-bold text-veil">{card.cooldown} turns</div>}
      {/* Sockets on the right border */}
      <div className="absolute -right-[7px] top-[128px] flex flex-col items-center">
        {sockets.map((id, i) => (
          <div key={i} className="flex flex-col items-center">
            {i > 0 && <span className="h-[5px] w-[3px]" style={{ background: id && sockets[i - 1] ? '#ffd36a' : '#3b3543', boxShadow: id && sockets[i - 1] ? '0 0 6px #ffcf5a' : undefined }} />}
            {onSocket ? <button type="button" aria-label={id ? `Remove ${Supports.get(id).name}` : 'Empty socket'} data-socket={i} className="rounded-full" onClick={() => onSocket(i)}>{id ? <GemIcon id={id} size={24} /> : <EmptySocket size={24} />}</button> : id ? <GemIcon id={id} size={20} /> : <EmptySocket size={20} />}
          </div>
        ))}
      </div>
      {card.corrupted && (
        <svg width={CARD_W} height={CARD_H} className="pointer-events-none absolute inset-0" aria-hidden="true">
          {(['top', 'bottom'] as const).map((c) => <g key={c} fill="none" strokeLinejoin="bevel"><path d={fracture(card.instanceId, c)} stroke="#5a0508" strokeWidth="5" /><path d={fracture(card.instanceId, c)} stroke="#ff3a2e" strokeWidth="1.8" /></g>)}
        </svg>
      )}
      {afflictions.length > 0 && (
        <>
          <svg width={CARD_W} height={CARD_H} className="pointer-events-none absolute inset-0" aria-hidden="true">
            {[[0, 50, CARD_W, 176], [CARD_W, 62, 0, 200]].map(([x1, y1, x2, y2], i) => (
              <g key={i} fill="none" strokeLinecap="round"><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#1a0820" strokeOpacity=".7" strokeWidth="11" strokeDasharray="11 7" /><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={i ? '#d2425a' : '#a765ea'} strokeOpacity=".72" strokeWidth="6" strokeDasharray="11 7" /></g>
            ))}
          </svg>
          <div className="absolute inset-x-0 top-[78px] flex flex-col items-center gap-1">{afflictions.map((a) => <span key={a} className="rounded border border-[#a765ea] bg-[#210d2c] px-2 py-[1px] text-[11px] font-bold text-[#e3c4ff]">{AFFLICTIONS[a].name}</span>)}</div>
        </>
      )}
    </div>
  );
}

/** Everything that does not fit on the card face. */
export function CardDetails({ card, extra }: { card: CardInstance | CombatCard; extra?: ReactNode }) {
  const def = Cards.get(card.defId);
  const corrupt = corruptionLine(card);
  const rows: ReactNode[] = [];
  if (isCombat(card)) for (const a of card.afflictions) rows.push(<div key={a}><b className="text-[#d9b0ff]">{AFFLICTIONS[a].name}.</b> {AFFLICTIONS[a].description}</div>);
  for (const l of affixLines(card)) rows.push(<div key={l} style={{ color: RARITY_TEXT[card.rarity] }}>{l}</div>);
  if (corrupt) rows.push(<div key="corrupt"><b className="text-[#ff7a6a]">Corrupted.</b> {corrupt}</div>);
  for (const id of card.socketedSupportIds) rows.push(<div key={id} className="flex gap-2"><GemIcon id={id} size={15} /><span><b>{Supports.get(id).name}.</b> {Supports.get(id).description}</span></div>);
  for (const g of cardGlossary(card)) rows.push(<div key={g.name}><b className="text-gold">{g.name}.</b> {g.text}</div>);
  if (extra) rows.push(<div key="extra">{extra}</div>);
  if (rows.length === 0) return null;
  return <div className="flex flex-col gap-1.5"><div className="font-display font-bold" style={{ color: RARITY_TEXT[card.rarity] }}>{def.name}</div>{rows}</div>;
}
export const SupportTip = ({ id, note, bare }: { id: string; note?: ReactNode; /** Leaves the icon out. */ bare?: boolean }) => {
  const s = Supports.get(id);
  return <div><div className="flex items-center gap-2 font-semibold">{!bare && <GemIcon id={id} size={16} />}{s.name}</div><div>{s.description}</div><div className="mt-1 text-ash">{supportLine(s)}</div>{note}</div>;
};
