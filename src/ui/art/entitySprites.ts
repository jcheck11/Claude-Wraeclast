import { hashString, mulberry32, type RandomFn } from '../../engine/rng';
import type { SpriteSpec } from '../../engine/types';

/** Design space: the feet stand on (0, 0), up is negative y, a normal humanoid is about 150 tall. Sprites face right. */
export const SPRITE_W = 340;
export const SPRITE_H = 260;
const GROUND = 226;

type Ctx = CanvasRenderingContext2D;
export type SpriteAction = 'none' | 'attack' | 'hit' | 'death';
export interface SpritePose {
  action: SpriteAction;
  /** Milliseconds since the action started. */
  actionMs: number;
  frozen: boolean;
  stunned: boolean;
  electrocuted: boolean;
  rareElite: boolean;
}
export const IDLE_POSE: SpritePose = { action: 'none', actionMs: 0, frozen: false, stunned: false, electrocuted: false, rareElite: false };
export const ACTION_MS: Record<Exclude<SpriteAction, 'none'>, number> = { attack: 460, hit: 240, death: 350 };

const COMPANIONS: Record<string, SpriteSpec> = {
  skeleton: { rig: 'humanoid', primary: '#d6cbb0', secondary: '#4a4234', glow: '#8f6bff', weapon: 'sword', scale: 0.72 },
  ballista: { rig: 'construct', primary: '#7a6248', secondary: '#33271c', glow: '#5fd0a0', weapon: 'bow', scale: 0.62 },
  hellhound: { rig: 'beast', primary: '#5a2018', secondary: '#260d0a', glow: '#ff7a2a', weapon: 'claws', scale: 0.7, horns: true },
};
export const companionSprite = (key: string): SpriteSpec => COMPANIONS[key] ?? COMPANIONS.skeleton;

/* ---------- colour and shape helpers ---------- */

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
/** Vertical form lighting: lit from the upper left, dropping into shadow. */
function lit(ctx: Ctx, hex: string, x: number, y: number, h: number): CanvasGradient {
  const g = ctx.createLinearGradient(x - 14, y, x + 18, y + h);
  g.addColorStop(0, shade(hex, 0.28));
  g.addColorStop(0.4, hex);
  g.addColorStop(1, shade(hex, -0.55));
  return g;
}
function poly(ctx: Ctx, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}
function ink(ctx: Ctx, fill: string | CanvasGradient, width = 2.5): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = 'rgba(8,6,9,.9)';
  ctx.lineJoin = 'round';
  ctx.stroke();
}
function halo(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
/** A tapered limb from a to b with a joint in the middle. */
function limb(ctx: Ctx, ax: number, ay: number, kx: number, ky: number, bx: number, by: number, w0: number, w1: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [pad, c] of [[4, 'rgba(8,6,9,.9)'], [0, color], [-0.55 * w0, shade(color, 0.22)]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1, w0 + pad);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(kx, ky);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, w1 + pad);
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
}

function weapon(ctx: Ctx, s: SpriteSpec, t: number): void {
  const steel = '#a9a4a0';
  const grip = '#33241a';
  const shaft = (len: number, below: number): void => {
    ctx.beginPath();
    ctx.rect(-2.5, -len, 5, len + below);
    ink(ctx, grip, 2);
  };
  switch (s.weapon) {
    case 'sword':
      poly(ctx, [[-5, -10], [-4, -72], [0, -84], [4, -72], [5, -10]]);
      ink(ctx, lit(ctx, steel, 0, -80, 70), 2);
      ctx.beginPath(); ctx.rect(-13, -12, 26, 5); ink(ctx, s.primary, 2);
      shaft(8, 12);
      break;
    case 'hammer':
      shaft(74, 26);
      poly(ctx, [[-24, -92], [24, -92], [28, -86], [28, -66], [22, -60], [-22, -60], [-28, -66], [-28, -86]]);
      ink(ctx, lit(ctx, '#8a8078', 0, -92, 32));
      halo(ctx, 0, -76, 16, s.glow, 0.7);
      break;
    case 'axe':
      shaft(80, 22);
      ctx.beginPath();
      ctx.moveTo(2, -74); ctx.quadraticCurveTo(26, -92, 36, -82); ctx.quadraticCurveTo(44, -58, 30, -38); ctx.quadraticCurveTo(18, -52, 2, -50); ctx.closePath();
      ink(ctx, lit(ctx, steel, 16, -88, 50));
      break;
    case 'staff':
      shaft(88, 40);
      ctx.beginPath(); ctx.arc(0, -98, 13, Math.PI * 0.75, Math.PI * 2.25);
      ctx.strokeStyle = s.primary; ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -98, 7, 0, Math.PI * 2); ink(ctx, s.glow, 1.5);
      halo(ctx, 0, -98, 30 + Math.sin(t / 420) * 4, s.glow, 0.9);
      break;
    case 'scythe':
      shaft(92, 34);
      ctx.beginPath(); ctx.moveTo(-4, -92); ctx.quadraticCurveTo(38, -108, 62, -66); ctx.quadraticCurveTo(34, -86, -2, -78); ctx.closePath();
      ink(ctx, lit(ctx, steel, 28, -104, 40));
      break;
    case 'bow':
      ctx.rotate(-0.42);
      ctx.beginPath(); ctx.moveTo(-6, -46); ctx.quadraticCurveTo(22, 0, -6, 46); ctx.strokeStyle = 'rgba(8,6,9,.9)'; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = shade(s.primary, 0.25); ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -46); ctx.lineTo(-22, 0); ctx.lineTo(-6, 46); ctx.strokeStyle = '#d9cfbd'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.rect(-40, -4, 62, 8); ink(ctx, grip, 2);
      poly(ctx, [[34, 0], [20, -5], [20, 5]]); ink(ctx, s.glow, 1.5);
      halo(ctx, 28, 0, 14, s.glow, 0.8);
      break;
    case 'orb':
      halo(ctx, 0, -16, 28 + Math.sin(t / 380) * 4, s.glow, 0.9);
      ctx.beginPath(); ctx.arc(0, -16, 10, 0, Math.PI * 2); ink(ctx, lit(ctx, '#ffffff', 0, -26, 20), 1.5);
      break;
    case 'claws':
      for (let i = -1; i <= 1; i++) { poly(ctx, [[i * 6 - 3, 0], [i * 9 + 6, -24], [i * 6 + 3, 0]]); ink(ctx, '#d8ccb4', 1.5); }
      break;
    case 'none':
      break;
  }
}

function eyes(ctx: Ctx, s: SpriteSpec, x: number, y: number, gap: number, r: number): void {
  for (const dx of [-gap / 2, gap / 2]) {
    halo(ctx, x + dx, y, r * 4.5, s.glow, 0.9);
    ctx.beginPath();
    ctx.ellipse(x + dx, y, r * 1.3, r * 0.8, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8e0';
    ctx.fill();
  }
}
function horns(ctx: Ctx, x: number, y: number, k: number): void {
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + d * 8 * k, y);
    ctx.quadraticCurveTo(x + d * 30 * k, y - 6 * k, x + d * 26 * k, y - 34 * k);
    ctx.quadraticCurveTo(x + d * 18 * k, y - 14 * k, x + d * 2 * k, y - 9 * k);
    ctx.closePath();
    ink(ctx, lit(ctx, '#b9a888', x, y - 34 * k, 34 * k), 2);
  }
}

interface RigArgs { ctx: Ctx; s: SpriteSpec; t: number; breath: number; swing: number; rand: RandomFn }

function humanoid({ ctx, s, breath, swing, t, rand }: RigArgs, giant: boolean): void {
  const wide = giant ? 1.45 : 1;
  const hip = -62;
  const chest = -112 - breath * 2.4;
  const variant = rand();
  // Aura/Back
  if (s.cape) {
    const sway = Math.sin(t / 700) * 6;
    ctx.beginPath();
    ctx.moveTo(-16 * wide, chest - 4);
    ctx.quadraticCurveTo(-52 * wide + sway, -60, -44 * wide + sway, -4);
    for (let i = 0; i < 5; i++) ctx.lineTo((-44 + i * 16) * wide + sway * (1 - i / 5), -4 - (i % 2) * 9);
    ctx.lineTo(18 * wide, chest);
    ctx.closePath();
    ink(ctx, lit(ctx, s.secondary, -20, chest, 110));
  }
  // Shield/right arm sits behind the torso
  limb(ctx, 16 * wide, chest + 4, 30 * wide, chest + 26, 34 * wide, chest + 44, 12 * wide, 10 * wide, shade(s.primary, -0.35));
  // Legs
  limb(ctx, -10 * wide, hip, -16 * wide, -32, -17 * wide, -5, 16 * wide, 12 * wide, shade(s.secondary, 0.08));
  limb(ctx, 10 * wide, hip, 16 * wide, -32, 15 * wide, -5, 16 * wide, 12 * wide, s.secondary);
  for (const x of [-17, 15]) { ctx.beginPath(); ctx.ellipse(x * wide + 4, -4, 12 * wide, 6, 0, 0, Math.PI * 2); ink(ctx, shade(s.secondary, -0.3), 2); }
  // Body
  ctx.beginPath();
  ctx.moveTo(-26 * wide, chest - 2);
  ctx.quadraticCurveTo(0, chest - 14, 26 * wide, chest - 2);
  ctx.quadraticCurveTo(24 * wide, hip - 14, 15 * wide, hip + 6);
  ctx.lineTo(-15 * wide, hip + 6);
  ctx.quadraticCurveTo(-24 * wide, hip - 14, -26 * wide, chest - 2);
  ctx.closePath();
  ink(ctx, lit(ctx, s.primary, 0, chest - 10, 62));
  ctx.strokeStyle = shade(s.primary, -0.45);
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-18 * wide, chest + 14 + i * 11); ctx.quadraticCurveTo(0, chest + 20 + i * 11, 18 * wide, chest + 14 + i * 11); ctx.stroke(); }
  poly(ctx, [[-17 * wide, hip - 4], [17 * wide, hip - 4], [21 * wide, hip + 20], [8 * wide, hip + 14], [0, hip + 24], [-8 * wide, hip + 14], [-21 * wide, hip + 20]]);
  ink(ctx, lit(ctx, s.secondary, 0, hip - 4, 26), 2);
  halo(ctx, 0, chest + 16, 17, s.glow, 0.55 + breath * 0.15);
  // Head/helm
  const hy = chest - 25;
  const hr = giant ? 15 : 16;
  if (s.horns) horns(ctx, 3, hy - 6, giant ? 1.2 : 0.95);
  ctx.beginPath();
  if (variant < 0.4) { ctx.moveTo(-hr, hy + 13); ctx.lineTo(-hr, hy - 6); ctx.quadraticCurveTo(2, hy - 27, hr + 2, hy - 4); ctx.lineTo(hr + 3, hy + 10); ctx.lineTo(4, hy + 17); }
  else if (variant < 0.7) { ctx.moveTo(-hr - 3, hy + 15); ctx.quadraticCurveTo(-hr - 5, hy - 22, 2, hy - 25); ctx.quadraticCurveTo(hr + 7, hy - 18, hr + 4, hy + 14); ctx.quadraticCurveTo(2, hy + 22, -hr - 3, hy + 15); }
  else ctx.ellipse(2, hy, hr, hr + 3, 0, 0, Math.PI * 2);
  ctx.closePath();
  ink(ctx, lit(ctx, variant < 0.7 ? shade2hex(s.primary) : '#b9a58c', 0, hy - 24, 40));
  ctx.beginPath();
  ctx.ellipse(6, hy + 2, 10, 7.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,4,8,.9)';
  ctx.fill();
  eyes(ctx, s, 7, hy + 1, 9, 1.9);
  // Shoulder plates
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 25 * wide, chest + 1, 13 * wide, 10 * wide, d * 0.35, 0, Math.PI * 2); ink(ctx, lit(ctx, s.primary, d * 25 * wide, chest - 10, 22)); }
  // Weapon/left arm
  ctx.save();
  ctx.translate(-22 * wide, chest + 4);
  ctx.rotate(-swing * 0.9 + Math.sin(t / 950) * 0.03);
  const handX = 34 * wide;
  const handY = 34;
  limb(ctx, 0, 0, 6 * wide, 28, handX, handY, 13 * wide, 11 * wide, s.primary);
  ctx.translate(handX, handY);
  ctx.rotate(0.3 + swing * 1.5);
  ctx.scale(giant ? 1.2 : 1, giant ? 1.2 : 1);
  weapon(ctx, s, t);
  ctx.restore();
  ctx.save();
  ctx.translate(-22 * wide, chest + 4);
  ctx.rotate(-swing * 0.9 + Math.sin(t / 950) * 0.03);
  ctx.beginPath(); ctx.arc(handX, handY, 6.5 * wide, 0, Math.PI * 2); ink(ctx, shade(s.primary, -0.2), 2);
  ctx.restore();
}
/** Helms are slightly darker steel than the armor. */
function shade2hex(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): string => Math.round(v * 0.82).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

function beast({ ctx, s, breath, swing, t }: RigArgs): void {
  const y = -52 - breath * 2;
  const step = Math.sin(t / 500) * 2;
  ctx.beginPath(); // tail
  ctx.moveTo(-48, y + 4); ctx.quadraticCurveTo(-86, y - 12 + step * 3, -92, y - 40 + step * 4);
  ctx.strokeStyle = 'rgba(8,6,9,.9)'; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = s.secondary; ctx.lineWidth = 7; ctx.stroke();
  for (const [x, c] of [[-34, -0.4], [22, -0.4], [-46, 0], [34, 0]] as const) limb(ctx, x, y + 12, x - 8, y + 32, x + 4 + (x > 0 ? swing * 22 : 0), -4 - (x > 0 ? swing * 16 : 0), 15, 9, shade(s.primary, c));
  ctx.beginPath();
  ctx.moveTo(-54, y + 10); ctx.quadraticCurveTo(-52, y - 26, -10, y - 22); ctx.quadraticCurveTo(26, y - 40, 48, y - 14); ctx.quadraticCurveTo(52, y + 18, 20, y + 20); ctx.quadraticCurveTo(-20, y + 30, -54, y + 10); ctx.closePath();
  ink(ctx, lit(ctx, s.primary, 0, y - 34, 64));
  for (let i = 0; i < 6; i++) { const x = -42 + i * 15; poly(ctx, [[x - 6, y - 17 - i * 1.6], [x - 3, y - 40 - (i % 2) * 7 - i], [x + 7, y - 19 - i * 1.6]]); ink(ctx, s.secondary, 1.8); }
  ctx.save();
  ctx.translate(48 + swing * 10, y - 16);
  ctx.rotate(-0.1 + swing * 0.3);
  if (s.horns) horns(ctx, 4, -12, 0.75);
  ctx.beginPath(); ctx.moveTo(-14, -18); ctx.quadraticCurveTo(16, -26, 28, -6); ctx.lineTo(44, 2); ctx.lineTo(38, 10); ctx.lineTo(8, 14); ctx.quadraticCurveTo(-16, 14, -14, -18); ctx.closePath();
  ink(ctx, lit(ctx, s.primary, 10, -22, 38));
  poly(ctx, [[8, 14], [38, 11], [34, 20 + swing * 8], [10, 22 + swing * 6]]); ink(ctx, s.secondary, 2);
  for (let i = 0; i < 4; i++) { poly(ctx, [[14 + i * 7, 10], [17 + i * 7, 18], [20 + i * 7, 10]]); ink(ctx, '#e8dcc0', 1); }
  eyes(ctx, s, 14, -7, 6, 2);
  ctx.restore();
}

function blob({ ctx, s, breath, swing, t, rand }: RigArgs): void {
  const w = 52 + breath * 3 + swing * 8;
  const h = 82 - breath * 4 - swing * 12;
  halo(ctx, 0, -h / 2, 70, s.glow, 0.3);
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    const wob = 1 + Math.sin(a * 5 + t / 420) * 0.045;
    ctx.lineTo(Math.cos(a) * w * wob, -Math.sin(a) * h * wob);
  }
  for (let i = 0; i <= 8; i++) ctx.lineTo(w - (i / 8) * w * 2, (i % 2) * 5);
  ctx.closePath();
  ink(ctx, lit(ctx, s.primary, 0, -h, h));
  for (let i = 0; i < 9; i++) {
    const x = (rand() - 0.5) * w * 1.3;
    const y = -8 - rand() * h * 0.6;
    ctx.beginPath(); ctx.arc(x, y - ((t / 90 + i * 20) % 18), 2.5 + rand() * 5, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? shade(s.primary, 0.25) : s.secondary; ctx.globalAlpha = 0.65; ctx.fill(); ctx.globalAlpha = 1;
  }
  if (s.horns) horns(ctx, 6, -h + 8, 0.9);
  ctx.beginPath(); ctx.ellipse(14, -h * 0.36, 21, 9 + swing * 8, 0, 0, Math.PI * 2); ink(ctx, '#0b070c', 2);
  for (let i = 0; i < 5; i++) { poly(ctx, [[-1 + i * 7, -h * 0.36 - 7], [2 + i * 7, -h * 0.36 + 3], [5 + i * 7, -h * 0.36 - 7]]); ink(ctx, '#e8dcc0', 1); }
  eyes(ctx, s, 13, -h * 0.66, 20, 3);
}

function floating({ ctx, s, breath, swing, t, rand }: RigArgs): void {
  const y = -96 - Math.sin(t / 760) * 7;
  halo(ctx, 0, y, 84, s.glow, 0.42 + breath * 0.08);
  for (let i = 0; i < 6; i++) { // trailing rags
    const x = -26 + i * 10;
    ctx.beginPath(); ctx.moveTo(x - 6, y + 12); ctx.quadraticCurveTo(x + Math.sin(t / 420 + i) * 9, y + 44, x - 10 + Math.sin(t / 360 + i) * 11, y + 66 + (i % 3) * 9); ctx.lineTo(x + 7, y + 12); ctx.closePath();
    ink(ctx, lit(ctx, s.secondary, x, y, 72), 1.8);
  }
  ctx.beginPath(); ctx.moveTo(-32, y + 16); ctx.quadraticCurveTo(-40, y - 26, 0, y - 42); ctx.quadraticCurveTo(40, y - 26, 32, y + 16); ctx.quadraticCurveTo(0, y + 32, -32, y + 16); ctx.closePath();
  ink(ctx, lit(ctx, s.primary, 0, y - 40, 66));
  if (s.horns) horns(ctx, 2, y - 32, 1);
  ctx.beginPath(); ctx.ellipse(7, y - 8, 19, 16, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(6,4,10,.92)'; ctx.fill();
  eyes(ctx, s, 9, y - 9, 13, 2.8);
  for (let i = 0; i < 5; i++) { // orbiting shards
    const a = t / 900 + (i / 5) * Math.PI * 2;
    const r = 56 + rand() * 10 + swing * 18;
    ctx.save(); ctx.translate(Math.cos(a) * r, y + Math.sin(a) * r * 0.42); ctx.rotate(a * 2);
    poly(ctx, [[0, -11], [5, 0], [0, 11], [-5, 0]]); ink(ctx, lit(ctx, s.primary, 0, -10, 20), 1.6); ctx.restore();
  }
  if (s.weapon !== 'none') { ctx.save(); ctx.translate(40 + swing * 16, y + 22); ctx.rotate(0.15 + swing * 0.9); ctx.scale(0.8, 0.8); weapon(ctx, s, t); ctx.restore(); }
}

function serpent({ ctx, s, breath, swing, t }: RigArgs): void {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= 26; i++) {
    const k = i / 26;
    pts.push([-66 + k * 92 + Math.sin(k * 7 + t / 620) * 15 * (1 - k * 0.4) + swing * 24 * k, -10 - k * k * 112 - breath * 3 * k, 9 + Math.sin(k * Math.PI * 0.86) * 17]);
  }
  for (const [x, y, r] of pts) { ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(8,6,9,.9)'; ctx.fill(); }
  pts.forEach(([x, y, r], i) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = lit(ctx, i % 3 ? s.primary : s.secondary, x, y - r, r * 2); ctx.fill(); });
  const [hx, hy] = pts[pts.length - 1];
  ctx.save(); ctx.translate(hx + 8, hy - 8); ctx.rotate(0.1 + swing * 0.35);
  if (s.horns) horns(ctx, 0, -8, 0.8);
  ctx.beginPath(); ctx.moveTo(-20, -10); ctx.quadraticCurveTo(6, -28, 40, -2); ctx.lineTo(34, 7); ctx.quadraticCurveTo(4, 18, -20, 12); ctx.closePath(); ink(ctx, lit(ctx, s.primary, 6, -22, 36));
  poly(ctx, [[4, 10], [34, 8], [28, 18 + swing * 9]]); ink(ctx, s.secondary, 2);
  for (const x of [16, 26]) { poly(ctx, [[x, 7], [x + 2, 19], [x + 5, 7]]); ink(ctx, '#efe4cb', 1); }
  eyes(ctx, s, 10, -5, 8, 2.4);
  ctx.restore();
}

function construct({ ctx, s, breath, swing, t, rand }: RigArgs): void {
  const y = -104 - breath * 1.4;
  limb(ctx, 26, y + 18, 46, y + 38, 44, y + 66, 18, 15, shade(s.primary, -0.35));
  for (const x of [-22, 22]) { ctx.beginPath(); ctx.rect(x - 13, -46, 26, 42); ink(ctx, lit(ctx, s.secondary, x, -46, 42)); ctx.beginPath(); ctx.rect(x - 18, -10, 38, 10); ink(ctx, lit(ctx, s.primary, x, -10, 10)); }
  poly(ctx, [[-44, y], [-30, y - 12], [30, y - 12], [44, y], [36, -42], [-36, -42]]);
  ink(ctx, lit(ctx, s.primary, 0, y - 12, 76));
  ctx.strokeStyle = shade(s.primary, -0.5); ctx.lineWidth = 2;
  ctx.strokeRect(-26, y + 6, 52, 40);
  for (const [x, yy] of [[-34, y + 2], [34, y + 2], [-30, -50], [30, -50]] as const) { ctx.beginPath(); ctx.arc(x, yy, 3, 0, Math.PI * 2); ctx.fillStyle = shade(s.primary, 0.35); ctx.fill(); }
  halo(ctx, 0, y + 26, 30 + Math.sin(t / 300) * 3, s.glow, 0.95);
  ctx.save(); ctx.translate(0, y + 26); ctx.rotate(t / 1700);
  ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const r = i % 2 ? 15 : 11; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ink(ctx, s.glow, 2);
  ctx.restore();
  poly(ctx, [[-15, y - 12], [-18, y - 34], [-6, y - 42], [16, y - 40], [20, y - 14]]); ink(ctx, lit(ctx, s.secondary, 0, y - 42, 30));
  if (s.horns) horns(ctx, 0, y - 36, 0.8);
  ctx.beginPath(); ctx.rect(-6, y - 30, 26, 7); ctx.fillStyle = '#0a0608'; ctx.fill();
  eyes(ctx, s, 8, y - 26.5, 11, 2.2);
  if (rand() < 0.6) { ctx.beginPath(); ctx.rect(-36, y - 36, 10, 26); ink(ctx, s.secondary, 2); halo(ctx, -31, y - 42 - ((t / 40) % 16), 12, '#8a8a8a', 0.3); }
  ctx.save(); ctx.translate(-38, y + 14); ctx.rotate(-swing * 0.8);
  limb(ctx, 0, 0, 2, 30, 26, 42, 20, 17, s.primary);
  ctx.translate(28, 42);
  if (s.weapon === 'none') { ctx.beginPath(); ctx.rect(-12, -11, 26, 24); ink(ctx, lit(ctx, s.primary, 0, -11, 24)); }
  else { ctx.rotate(0.2 + swing * 1.4); weapon(ctx, s, t); }
  ctx.restore();
}

/* ---------- animation ---------- */

/** Every rig is drawn at one size so nothing clips; hosts size the canvas with spriteScale(). */
const FIT = 0.98;
export const spriteScale = (spec: SpriteSpec): number => spec.scale * (spec.rig === 'giant' ? 0.92 : 1.02);

const easeOutElastic = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-9 * k) * Math.sin((k * 8 - 0.75) * ((2 * Math.PI) / 3)) + 1);
/** 180ms lunge, 60ms hitstop, elastic return. */
function lunge(ms: number): number {
  if (ms < 180) return (ms / 180) ** 2;
  if (ms < 240) return 1;
  return Math.max(0, 1 - easeOutElastic((ms - 240) / 220));
}

/** Draws one frame. Everything is a pure function of (id, spec, pose, time). The context must cover SPRITE_W x SPRITE_H units. */
export function drawEntity(ctx: Ctx, id: string, spec: SpriteSpec, pose: SpritePose, time: number): void {
  const seed = hashString(id);
  // Frozen bodies hold their pose.
  const t = pose.frozen ? seed % 2400 : time + (seed % 2400);
  const breath = Math.sin((t / 2400) * Math.PI * 2);
  const swing = pose.action === 'attack' ? lunge(pose.actionMs) : 0;
  const hitK = pose.action === 'hit' ? pose.actionMs / ACTION_MS.hit : 1;
  const shake = hitK < 1 ? Math.sin(pose.actionMs / 11) * 4 * (1 - hitK) : 0;
  const scale = FIT;

  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
  ctx.save();
  ctx.translate(SPRITE_W / 2, GROUND);
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 52 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose.rareElite) runeRing(ctx, time, scale);
  ctx.translate(shake + swing * 34, 0);
  if (pose.stunned) ctx.rotate((-8 * Math.PI) / 180);
  ctx.rotate(swing * 0.09);
  ctx.scale(scale, scale);
  const args: RigArgs = { ctx, s: spec, t, breath, swing, rand: mulberry32(seed) };
  switch (spec.rig) {
    case 'humanoid': humanoid(args, false); break;
    case 'giant': humanoid(args, true); break;
    case 'beast': beast(args); break;
    case 'blob': blob(args); break;
    case 'floating': floating(args); break;
    case 'serpent': serpent(args); break;
    case 'construct': construct(args); break;
  }
  ctx.restore();

  if (pose.action === 'hit' && pose.actionMs < 120) tint(ctx, `rgba(255,255,255,${0.85 * (1 - pose.actionMs / 160)})`);
  if (pose.frozen) iceShell(ctx, seed, scale);
  if (pose.electrocuted) arcs(ctx, time, scale);
  if (pose.stunned) stars(ctx, time, scale, spec.rig);
  if (pose.action === 'death') dissolve(ctx, pose.actionMs / ACTION_MS.death, seed);
}

/** Colours only the pixels already drawn. */
function tint(ctx: Ctx, color: string): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
  ctx.restore();
}
function runeRing(ctx: Ctx, time: number, k: number): void {
  ctx.save();
  ctx.scale(k, k * 0.3);
  ctx.rotate(time / 1800);
  ctx.strokeStyle = '#e0b040';
  ctx.shadowColor = '#ffcf5a';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3;
  for (const r of [66, 78]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 66, Math.sin(a) * 66); ctx.lineTo(Math.cos(a + 0.18) * 78, Math.sin(a + 0.18) * 78); ctx.stroke();
  }
  ctx.restore();
}
function iceShell(ctx: Ctx, seed: number, k: number): void {
  tint(ctx, 'rgba(120,210,240,.42)');
  const rand = mulberry32(seed ^ 0x1ce);
  ctx.save();
  ctx.translate(SPRITE_W / 2, GROUND);
  ctx.scale(k, k);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 14;
    const h = 60 + rand() * 90 * (1 - Math.abs(i - 4) / 6);
    const w = 11 + rand() * 8;
    poly(ctx, [[x - w, 2], [x - w * 0.8, -h * 0.7], [x + (rand() - 0.5) * 8, -h], [x + w * 0.9, -h * 0.62], [x + w, 2]]);
    ctx.fillStyle = 'rgba(170,232,250,.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,250,255,.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}
function arcs(ctx: Ctx, time: number, k: number): void {
  const rand = mulberry32(Math.floor(time / 70)); // new jagged paths about 14 times a second
  ctx.save();
  ctx.translate(SPRITE_W / 2, GROUND);
  ctx.scale(k, k);
  ctx.shadowColor = '#6fe6ff';
  ctx.shadowBlur = 9;
  for (let i = 0; i < 4; i++) {
    let x = (rand() - 0.5) * 80;
    let y = -rand() * 130;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 6; j++) ctx.lineTo((x += (rand() - 0.5) * 36), (y += (rand() - 0.42) * 34));
    ctx.strokeStyle = i % 2 ? '#ffffff' : '#7fe8ff';
    ctx.lineWidth = i % 2 ? 1.4 : 2.4;
    ctx.stroke();
  }
  ctx.restore();
}
function stars(ctx: Ctx, time: number, k: number, rig: SpriteSpec['rig']): void {
  const top = rig === 'beast' ? 96 : rig === 'blob' ? 100 : 166;
  for (let i = 0; i < 4; i++) {
    const a = time / 420 + (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.translate(SPRITE_W / 2 + (Math.cos(a) * 30 - 14) * k, GROUND - top * k + Math.sin(a) * 8);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(a);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) { const r = p % 2 ? 3 : 7.5; const b = (p / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(b) * r, Math.sin(b) * r); }
    ctx.closePath();
    ctx.shadowColor = '#ffd24a';
    ctx.shadowBlur = 8;
    ink(ctx, '#ffd864', 1);
    ctx.restore();
  }
}
/** Erases the sprite from the feet up behind a ragged, glowing edge. */
function dissolve(ctx: Ctx, k: number, seed: number): void {
  const rand = mulberry32(seed ^ 0xdead);
  const line = SPRITE_H - k * (SPRITE_H + 30);
  ctx.save();
  tint(ctx, `rgba(20,8,6,${0.5 * k})`);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, SPRITE_H);
  for (let x = 0; x <= SPRITE_W; x += 8) ctx.lineTo(x, line + rand() * 34);
  ctx.lineTo(SPRITE_W, SPRITE_H);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(0, line - 26, 0, line + 34);
  g.addColorStop(0, 'rgba(255,120,40,0)');
  g.addColorStop(1, 'rgba(255,170,80,.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, line - 26, SPRITE_W, 80);
  ctx.restore();
}
