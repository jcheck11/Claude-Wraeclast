import type { ReactNode } from 'react';
import { Supports } from '../../content';
import type { CurrencyId, GemColor, IntentKind, NodeType } from '../../engine/types';

const Svg = ({ size = 18, children, className }: { size?: number; children: ReactNode; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" style={{ flex: 'none' }}>{children}</svg>
);
const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ORB_COLORS: Record<CurrencyId, [string, string]> = {
  transmute: ['#7fa8d8', '#23405f'], augment: ['#8fd0c0', '#1f4d44'], regal: ['#f0cf6a', '#6a4a10'], chaos: ['#e0a25a', '#5a2f12'], jeweller: ['#d6d6de', '#4a4a58'], vaal: ['#f0483a', '#4a0a0c'],
};
export function OrbIcon({ id, size = 22 }: { id: CurrencyId; size?: number }) {
  const [light, dark] = ORB_COLORS[id];
  const g = `orb-${id}`;
  return (
    <Svg size={size}>
      <defs><radialGradient id={g} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset=".3" stopColor={light} /><stop offset="1" stopColor={dark} /></radialGradient></defs>
      <circle cx="12" cy="12" r="9.5" fill={`url(#${g})`} stroke="#0b0a0d" strokeWidth="1.2" />
      <g fill="none" stroke={dark} strokeWidth="1.5" strokeLinecap="round">
        {id === 'transmute' && <path d="M12 6v12M8 9l4-3 4 3" />}
        {id === 'augment' && <path d="M12 7v10M7 12h10" />}
        {id === 'regal' && <path d="M7 15l-.6-6 3.4 3L12 7.5l2.2 4.5 3.4-3-.6 6z" />}
        {id === 'chaos' && <path d="M7 9c3-3 7-2 9 1M17 15c-3 3-7 2-9-1M16 7v3h-3M8 17v-3h3" />}
        {id === 'jeweller' && <path d="M7.5 10h9L12 17zM7.5 10L10 7h4l2.5 3" />}
        {id === 'vaal' && <path d="M7 12c2-3.5 8-3.5 10 0-2 3.5-8 3.5-10 0zM12 10.5v3" />}
      </g>
    </Svg>
  );
}

export function IntentIcon({ kind, size = 20 }: { kind: IntentKind; size?: number }) {
  switch (kind) {
    case 'attack': return <Svg size={size}><path {...stroke} d="M19 4L9 14M19 4h-4M19 4v4M6 12l6 6M8 15l-4 5" /></Svg>;
    case 'multi_attack': return <Svg size={size}><path {...stroke} d="M20 4l-9 9M4 4l9 9M8 13l3 3-4 4M16 13l-3 3 4 4" /></Svg>;
    case 'slam_aoe': return <Svg size={size}><path {...stroke} d="M7 3h10v6H7zM12 9v6M3 20l3-4 3 4 3-5 3 5 3-4 3 4" /></Svg>;
    case 'guard': return <Svg size={size}><path {...stroke} d="M12 3l7 3c0 7-2 12-7 15-5-3-7-8-7-15z" /></Svg>;
    case 'buff': return <Svg size={size}><path {...stroke} d="M12 20V5M6 11l6-6 6 6" /></Svg>;
    case 'debuff': return <Svg size={size}><path {...stroke} d="M12 4v15M6 13l6 6 6-6" /></Svg>;
    case 'afflict_card': return <Svg size={size}><path {...stroke} d="M7 3h10v18H7zM7 8l10 8M17 8L7 16" /></Svg>;
  }
}

export const NODE_LABEL: Record<NodeType, string> = { combat: 'Combat', elite: 'Elite', event: 'Event', campfire: 'Campfire', merchant: 'Merchant', treasure: 'Treasure', boss: 'Act Boss' };
export const NODE_COLOR: Record<NodeType, string> = { combat: '#c9beac', elite: '#ff7a5a', event: '#a9b6ff', campfire: '#ffb35a', merchant: '#8fd6a4', treasure: '#f0cf6a', boss: '#ff4a3a' };
export function NodeIcon({ type, size = 24 }: { type: NodeType; size?: number }) {
  switch (type) {
    case 'combat': return <Svg size={size}><path {...stroke} d="M20 4l-9 9M4 4l9 9M8 13l3 3-4 4M16 13l-3 3 4 4" /></Svg>;
    case 'elite': return <Svg size={size}><path {...stroke} d="M5 11c0-5 3-7 7-7s7 2 7 7c0 3-2 4-2 6H7c0-2-2-3-2-6zM9 20h6M3 7C1 5 2 2 2 2s1 3 4 3M21 7c2-2 1-5 1-5s-1 3-4 3" /><circle cx="9.5" cy="11" r="1.5" fill="currentColor" /><circle cx="14.5" cy="11" r="1.5" fill="currentColor" /></Svg>;
    case 'event': return <Svg size={size}><path {...stroke} d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3" /><circle cx="12" cy="18.5" r="1.3" fill="currentColor" /></Svg>;
    case 'campfire': return <Svg size={size}><path {...stroke} d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1.5 2 1.5 2C10 8 11 6 12 3zM5 21l14-3M5 18l14 3" /></Svg>;
    case 'merchant': return <Svg size={size}><path {...stroke} d="M8 8c-3 3-4 6-4 8 0 3 3 5 8 5s8-2 8-5c0-2-1-5-4-8zM8 8l-1-4h10l-1 4M12 12v5M10 14.5h4" /></Svg>;
    case 'treasure': return <Svg size={size}><path {...stroke} d="M3 11h18v9H3zM3 11c0-4 2-6 5-6h8c3 0 5 2 5 6M12 9v5" /></Svg>;
    case 'boss': return <Svg size={size}><path {...stroke} d="M3 8l3 9h12l3-9-5 4-4-7-4 7zM6 21h12" /></Svg>;
  }
}

export const GEM_HEX: Record<GemColor, string> = { red: '#d64545', green: '#45b36b', blue: '#4589d6' };
const SHAPE: Record<GemColor, ReactNode> = {
  red: <circle cx="12" cy="12" r="8" />, green: <path d="M12 3.5L21 19H3z" />, blue: <path d="M12 2.5L21 12l-9 9.5L3 12z" />,
};
const FACET: Record<GemColor, string> = { red: 'M7 9.5a6 6 0 0 1 6-3.4', green: 'M12 8L8 15', blue: 'M12 6.5L7.5 12' };
/** Shape and colour both encode the attribute: circle red, triangle green, diamond blue. */
export function GemIcon({ id, size = 18 }: { id: string; size?: number }) {
  const colors = Supports.get(id).colors;
  const main = colors[0];
  return (
    <Svg size={size}>
      <g fill={GEM_HEX[main]} stroke={colors[1] ? GEM_HEX[colors[1]] : '#0b0a0d'} strokeWidth={colors[1] ? 2.4 : 1.6} strokeLinejoin="round">{SHAPE[main]}</g>
      <path d={FACET[main]} stroke="#fff" strokeOpacity=".75" strokeWidth="2" fill="none" strokeLinecap="round" />
    </Svg>
  );
}
export const EmptySocket = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}><circle cx="12" cy="12" r="8" fill="#08070a" stroke="#4a4450" strokeWidth="2" /><path d="M6.5 9A6.5 6.5 0 0 1 14 5.8" stroke="#000" strokeWidth="2" fill="none" /></Svg>
);

const LINE: Record<string, string> = {
  tree: 'M12 21v-6M12 15L6 9M12 15l6-6M12 12V6M6 9V6M18 9V6', gem: 'M6 4h12l4 6-10 11L2 10zM2 10h20M9 10l3 11 3-11', deck: 'M8 3h11v15H8zM5 6v15h11', gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  close: 'M5 5l14 14M19 5L5 19', gold: 'M12 4a8 4 0 1 0 0 8 8 4 0 0 0 0-8zM4 8v8c0 2 3.5 4 8 4s8-2 8-4V8M4 12c0 2 3.5 4 8 4s8-2 8-4', heart: 'M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12z',
  shard: 'M12 2l6 8-6 12L6 10zM6 10h12', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', check: 'M4 13l5 5L20 6', swap: 'M4 8h15l-4-4M20 16H5l4 4', dodge: 'M4 18c6 0 8-3 8-8M8 13l4-4 4 4M18 5v10', shield: 'M12 3l7 3c0 7-2 12-7 15-5-3-7-8-7-15z', skull: 'M5 11c0-5 3-7 7-7s7 2 7 7c0 3-2 4-2 6H7c0-2-2-3-2-6zM9 20h6',
};
export const Icon = ({ name, size = 18 }: { name: keyof typeof LINE; size?: number }) => <Svg size={size}><path {...stroke} d={LINE[name]} /></Svg>;
