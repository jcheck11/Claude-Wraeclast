import { hashString, mulberry32, type RandomFn } from '../../engine/rng';
import type { DamageType, Tag } from '../../engine/types';

export const ART_W = 240;
export const ART_H = 160;

interface Palette { core: string; mid: string; edge: string; spark: string; metal: string; metalDark: string }
/** Layer 1 colours, one set per damage type. */
export const ELEMENT_PALETTE: Record<DamageType, Palette> = {
  Fire: { core: '#e8672a', mid: '#7a2114', edge: '#160a08', spark: '#ffd08a', metal: '#d98a4a', metalDark: '#3a140c' },
  Cold: { core: '#7fd4ea', mid: '#25566e', edge: '#0a1218', spark: '#e2fbff', metal: '#b9dbe6', metalDark: '#1a3542' },
  Lightning: { core: '#8b7bff', mid: '#34297e', edge: '#0c0a1c', spark: '#ffe58a', metal: '#cfc6ff', metalDark: '#231c54' },
  Chaos: { core: '#8a3fc0', mid: '#2d1747', edge: '#0a0712', spark: '#7df0a0', metal: '#b79ad0', metalDark: '#241036' },
  Physical: { core: '#b5814a', mid: '#4f3826', edge: '#100c0a', spark: '#ffe2b0', metal: '#cbb79a', metalDark: '#3a2b20' },
};
const ELEMENTS: readonly DamageType[] = ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical'];
export const elementOf = (tags: readonly Tag[]): DamageType => ELEMENTS.find((e) => tags.includes(e)) ?? 'Physical';

type Ctx = CanvasRenderingContext2D;
type Motif = 'hammer' | 'axe' | 'bolts' | 'crossbow' | 'skull' | 'ribs' | 'lantern' | 'shield' | 'orb' | 'flame' | 'crystal' | 'storm' | 'vortex' | 'wing' | 'drop' | 'scroll';

/** Layer 3 motif, keyed by what the card does. */
export function motifFor(tags: readonly Tag[], rand: RandomFn): Motif {
  const has = (t: Tag): boolean => tags.includes(t);
  const either = (a: Motif, b: Motif): Motif => (rand() < 0.5 ? a : b);
  if (has('Spirit')) return 'orb';
  if (has('Curse')) return either('skull', 'lantern');
  if (has('Minion')) return either('ribs', 'skull');
  if (has('Slam')) return 'hammer';
  if (has('Melee') || has('Strike')) return either('axe', 'hammer');
  if (has('Movement') || has('Sly')) return has('Projectile') ? 'bolts' : 'wing';
  if (has('Ammo')) return either('crossbow', 'bolts');
  if (has('Projectile') && has('Attack')) return either('bolts', 'crossbow');
  if (has('Guard')) return 'shield';
  if (has('Fire')) return 'flame';
  if (has('Cold')) return 'crystal';
  if (has('Lightning')) return 'storm';
  if (has('Chaos')) return 'vortex';
  if (has('Attack')) return 'axe';
  if (has('Spell') && has('Physical')) return either('ribs', 'skull');
  if (has('Physical')) return either('drop', 'axe');
  return 'scroll';
}

function newCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  return [canvas, ctx];
}

let noise: HTMLCanvasElement | null = null;
/** 64x64 grain tile, shared by every card. */
function noiseTile(): HTMLCanvasElement {
  if (noise) return noise;
  const [canvas, ctx] = newCanvas(64, 64);
  const img = ctx.createImageData(64, 64);
  const rand = mulberry32(0x5eed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return (noise = canvas);
}

const path = (ctx: Ctx, pts: readonly (readonly [number, number])[], close = true): void => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (close) ctx.closePath();
};

/** Fills the current path with bevelled metal: gradient body, lit edge, dark outline. */
function forge(ctx: Ctx, p: Palette, y0: number, y1: number): void {
  const g = ctx.createLinearGradient(-20, y0, 26, y1);
  g.addColorStop(0, p.metal);
  g.addColorStop(0.45, p.metalDark);
  g.addColorStop(0.55, p.metal);
  g.addColorStop(1, p.metalDark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8,5,6,.85)';
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = p.spark;
  ctx.globalAlpha *= 0.55;
  ctx.stroke();
  ctx.globalAlpha /= 0.55;
}
function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
function haft(ctx: Ctx, p: Palette, top: number, bottom: number): void {
  ctx.beginPath();
  ctx.rect(-3.5, top, 7, bottom - top);
  ctx.fillStyle = '#2a1c14';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = p.metal;
  ctx.lineWidth = 2;
  for (let y = top + 26; y < bottom - 4; y += 9) {
    ctx.beginPath();
    ctx.moveTo(-3.5, y);
    ctx.lineTo(3.5, y - 4);
    ctx.stroke();
  }
}
function skull(ctx: Ctx, p: Palette, horned: boolean): void {
  if (horned) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 20, -22);
      ctx.bezierCurveTo(s * 46, -30, s * 54, -52, s * 40, -66);
      ctx.bezierCurveTo(s * 42, -46, s * 28, -38, s * 10, -36);
      ctx.closePath();
      forge(ctx, p, -60, -20);
    }
  }
  ctx.beginPath();
  ctx.moveTo(-30, -14);
  ctx.bezierCurveTo(-32, -46, 32, -46, 30, -14);
  ctx.bezierCurveTo(30, 0, 24, 6, 20, 10);
  ctx.lineTo(16, 28);
  ctx.lineTo(-16, 28);
  ctx.lineTo(-20, 10);
  ctx.bezierCurveTo(-24, 6, -30, 0, -30, -14);
  ctx.closePath();
  const g = ctx.createLinearGradient(-24, -40, 24, 30);
  g.addColorStop(0, '#efe4cb');
  g.addColorStop(1, '#6d5f4c');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(10,6,6,.9)';
  ctx.stroke();
  ctx.fillStyle = '#0a0608';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 12.5, -9, 8, 9, s * 0.25, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, s * 12.5, -8, 9, p.core, 0.95);
  }
  path(ctx, [[0, 0], [4, 9], [-4, 9]]);
  ctx.fill();
  ctx.strokeStyle = '#1a1010';
  ctx.lineWidth = 1.6;
  for (let x = -12; x <= 12; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, 28);
    ctx.stroke();
  }
}

function drawMotif(ctx: Ctx, m: Motif, p: Palette, rand: RandomFn): void {
  const tilt = (rand() - 0.5) * 0.5;
  switch (m) {
    case 'hammer':
      ctx.rotate(0.55 + tilt);
      haft(ctx, p, -30, 70);
      path(ctx, [[-34, -52], [-26, -58], [26, -58], [34, -52], [34, -24], [26, -18], [-26, -18], [-34, -24]]);
      forge(ctx, p, -58, -18);
      path(ctx, [[-10, -62], [10, -62], [12, -14], [-12, -14]]);
      forge(ctx, p, -62, -14);
      glow(ctx, 0, -38, 16, p.core, 0.9);
      break;
    case 'axe': {
      ctx.rotate(0.45 + tilt);
      haft(ctx, p, -62, 70);
      const double = rand() < 0.5;
      for (const s of double ? [-1, 1] : [1]) {
        ctx.beginPath();
        ctx.moveTo(s * 3, -50);
        ctx.bezierCurveTo(s * 20, -50, s * 30, -64, s * 44, -66);
        ctx.bezierCurveTo(s * 56, -40, s * 52, -14, s * 38, 2);
        ctx.bezierCurveTo(s * 30, -14, s * 18, -20, s * 3, -20);
        ctx.closePath();
        forge(ctx, p, -66, 2);
      }
      glow(ctx, 0, -36, 13, p.core, 0.8);
      break;
    }
    case 'bolts': {
      const n = 3 + Math.floor(rand() * 3);
      ctx.rotate(-0.5 + tilt * 0.6);
      for (let i = 0; i < n; i++) {
        const y = (i - (n - 1) / 2) * 17;
        const x = (rand() - 0.5) * 34;
        const trail = ctx.createLinearGradient(-110, 0, x, 0);
        trail.addColorStop(0, 'rgba(0,0,0,0)');
        trail.addColorStop(1, p.core);
        ctx.fillStyle = trail;
        ctx.fillRect(-110, y - 1.6, 110 + x, 3.2);
        path(ctx, [[x + 56, y], [x + 36, y - 7], [x + 40, y - 2], [x - 26, y - 2], [x - 34, y - 8], [x - 40, y - 8], [x - 34, y], [x - 40, y + 8], [x - 34, y + 8], [x - 26, y + 2], [x + 40, y + 2], [x + 36, y + 7]]);
        forge(ctx, p, y - 8, y + 8);
        glow(ctx, x + 52, y, 11, p.spark, 0.7);
      }
      break;
    }
    case 'crossbow':
      ctx.rotate(-0.4 + tilt);
      ctx.beginPath();
      ctx.moveTo(20, -62);
      ctx.quadraticCurveTo(52, 0, 20, 62);
      ctx.quadraticCurveTo(38, 0, 20, -62);
      ctx.closePath();
      forge(ctx, p, -60, 60);
      ctx.strokeStyle = '#d9cfbd';
      ctx.lineWidth = 1.2;
      path(ctx, [[20, -62], [-16, 0], [20, 62]], false);
      ctx.stroke();
      path(ctx, [[36, -5], [36, 5], [-34, 6], [-58, 20], [-64, 14], [-50, -6]]);
      forge(ctx, p, -8, 20);
      path(ctx, [[62, 0], [46, -5], [46, -1.5], [-14, -1.5], [-14, 1.5], [46, 1.5], [46, 5]]);
      ctx.fillStyle = p.spark;
      ctx.fill();
      glow(ctx, 58, 0, 18, p.core);
      break;
    case 'skull':
      ctx.scale(1.12, 1.12);
      ctx.translate(0, 8);
      skull(ctx, p, rand() < 0.7);
      break;
    case 'ribs':
      ctx.translate(0, 6);
      ctx.save();
      ctx.translate(0, -34);
      ctx.scale(0.62, 0.62);
      skull(ctx, p, false);
      ctx.restore();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const y = -10 + i * 11;
        const w = 36 - i * 4;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(s * w, y - 6, s * (w + 6), y + 12, s * 9, y + 17);
          ctx.strokeStyle = 'rgba(8,5,6,.9)';
          ctx.lineWidth = 7;
          ctx.stroke();
          ctx.strokeStyle = '#cdbf9f';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#e4d8bc';
      for (let y = -14; y < 50; y += 8) ctx.fillRect(-3.5, y, 7, 5.5);
      glow(ctx, 0, 14, 22, p.core, 0.9);
      break;
    case 'lantern':
      ctx.translate(0, 4);
      glow(ctx, 0, 4, 62, p.core, 0.8);
      ctx.beginPath();
      ctx.arc(0, -48, 9, 0, Math.PI * 2);
      ctx.strokeStyle = p.metal;
      ctx.lineWidth = 3;
      ctx.stroke();
      path(ctx, [[0, -42], [26, -22], [-26, -22]]);
      forge(ctx, p, -42, -22);
      path(ctx, [[-22, 34], [22, 34], [28, 46], [-28, 46]]);
      forge(ctx, p, 34, 46);
      ctx.fillStyle = p.core;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.bezierCurveTo(18, 6, 12, 26, 0, 28);
      ctx.bezierCurveTo(-12, 26, -18, 6, 0, -14);
      ctx.fill();
      glow(ctx, 0, 14, 16, p.spark);
      ctx.strokeStyle = p.metalDark;
      ctx.lineWidth = 4;
      for (const x of [-20, 0, 20]) { path(ctx, [[x, -22], [x, 34]], false); ctx.stroke(); }
      break;
    case 'shield': {
      const cross = rand();
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.bezierCurveTo(16, -52, 36, -50, 48, -52);
      ctx.bezierCurveTo(50, 0, 34, 42, 0, 66);
      ctx.bezierCurveTo(-34, 42, -50, 0, -48, -52);
      ctx.bezierCurveTo(-36, -50, -16, -52, 0, -62);
      ctx.closePath();
      forge(ctx, p, -60, 60);
      ctx.save();
      ctx.scale(0.8, 0.8);
      ctx.strokeStyle = p.spark;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = p.spark;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      if (cross < 0.5) {
        path(ctx, [[0, -44], [0, 46]], false); ctx.stroke();
        path(ctx, [[-34, -14], [34, -14]], false); ctx.stroke();
      }
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(0, -14);
        ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
        ctx.beginPath();
        ctx.arc(14, 0, 9, 0.5, Math.PI * 1.7);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      glow(ctx, 0, -14, 17, p.core);
      break;
    }
    case 'orb': {
      glow(ctx, 0, 0, 74, p.core, 0.7);
      const g = ctx.createRadialGradient(-10, -12, 2, 0, 0, 32);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.3, p.spark);
      g.addColorStop(0.7, p.core);
      g.addColorStop(1, p.mid);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.metal;
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = 2.4 - i * 0.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 50 + i * 9, 14 + i * 5, tilt + i * 1.05, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'flame':
      for (const [s, c] of [[1.25, p.mid], [0.95, p.core], [0.62, p.spark], [0.3, '#fff6d8']] as const) {
        ctx.save();
        ctx.translate(0, 52);
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-44, -6, -40, -44, -18, -60);
        ctx.bezierCurveTo(-18, -44, -8, -44, -6, -56);
        ctx.bezierCurveTo(-4, -76, 8, -86, 6, -102);
        ctx.bezierCurveTo(30, -82, 26, -58, 24, -48);
        ctx.bezierCurveTo(32, -48, 32, -58, 32, -62);
        ctx.bezierCurveTo(48, -36, 38, -4, 0, 0);
        ctx.fillStyle = c;
        ctx.globalAlpha = 0.88;
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, 0, 14, 60, p.core, 0.6);
      break;
    case 'crystal': {
      const n = 5;
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.translate(0, 40);
        ctx.rotate((i - 2) * 0.42 + (rand() - 0.5) * 0.12);
        const h = 104 - Math.abs(i - 2) * 24 + rand() * 8;
        path(ctx, [[-10, 0], [-13, -h * 0.7], [0, -h], [13, -h * 0.7], [10, 0]]);
        forge(ctx, p, -h, 0);
        path(ctx, [[0, 0], [2, -h * 0.72], [0, -h], [-13, -h * 0.7], [-10, 0]]);
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, 0, 22, 48, p.core, 0.8);
      break;
    }
    case 'storm':
      for (let b = 0; b < 3; b++) {
        let x = (b - 1) * 34 + (rand() - 0.5) * 12;
        const pts: [number, number][] = [[x, -78]];
        for (let y = -58; y <= 76; y += 17) pts.push([(x += (rand() - 0.5) * 38), y]);
        ctx.lineJoin = 'miter';
        ctx.shadowColor = p.core;
        ctx.shadowBlur = 16;
        for (const [w, c] of [[b === 1 ? 8 : 4, p.core], [b === 1 ? 3 : 1.5, '#fffbe6']] as const) {
          path(ctx, pts, false);
          ctx.lineWidth = w;
          ctx.strokeStyle = c;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }
      break;
    case 'vortex':
      glow(ctx, 0, 0, 70, p.core, 0.8);
      for (let a = 0; a < 5; a++) {
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.04) {
          const r = 6 + t * 62;
          const ang = a * ((Math.PI * 2) / 5) + t * 3.4 + tilt;
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r * 0.82);
        }
        ctx.strokeStyle = a % 2 ? p.spark : p.metal;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 5 - a * 0.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#07040b';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.spark;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    case 'wing':
      ctx.rotate(tilt * 0.6);
      for (let i = 0; i < 7; i++) {
        ctx.save();
        ctx.translate(-34, 34);
        ctx.rotate(-1.35 + i * 0.235);
        const l = 112 - i * 9;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(l * 0.5, -13, l, 0);
        ctx.quadraticCurveTo(l * 0.5, 7, 0, 5);
        ctx.closePath();
        forge(ctx, p, -12, 8);
        ctx.restore();
      }
      glow(ctx, -30, 30, 26, p.core);
      break;
    case 'drop': {
      glow(ctx, 0, 6, 70, '#b01c22', 0.7);
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.bezierCurveTo(12, -30, 38, -6, 38, 20);
      ctx.bezierCurveTo(38, 66, -38, 66, -38, 20);
      ctx.bezierCurveTo(-38, -6, -12, -30, 0, -64);
      ctx.closePath();
      const g = ctx.createRadialGradient(-10, 8, 4, 0, 18, 52);
      g.addColorStop(0, '#ff8a78');
      g.addColorStop(0.35, '#b8242a');
      g.addColorStop(1, '#3a060c');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.metal;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 18, 24, 2.2, 3.6);
      ctx.strokeStyle = 'rgba(255,230,220,.75)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.stroke();
      break;
    }
    case 'scroll':
      ctx.rotate(tilt * 0.4);
      ctx.fillStyle = '#c9b48a';
      ctx.fillRect(-40, -46, 80, 92);
      ctx.strokeStyle = '#2a1c14';
      ctx.lineWidth = 2;
      ctx.strokeRect(-40, -46, 80, 92);
      for (const y of [-52, 46]) {
        ctx.beginPath();
        ctx.rect(-48, y, 96, 9);
        forge(ctx, p, y, y + 9);
      }
      ctx.strokeStyle = '#5a3d28';
      ctx.lineWidth = 2;
      for (let y = -32; y < 16; y += 9) { path(ctx, [[-28, y], [2 + rand() * 26, y]], false); ctx.stroke(); }
      ctx.fillStyle = '#a8322f';
      ctx.beginPath();
      ctx.arc(14, 30, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
}

function runeRing(ctx: Ctx, p: Palette, rand: RandomFn): void {
  ctx.save();
  ctx.strokeStyle = p.spark;
  ctx.globalAlpha = 0.34;
  ctx.rotate(rand() * Math.PI);
  const rings = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < rings; i++) {
    const r = 56 + i * 15;
    const gaps = 2 + Math.floor(rand() * 4);
    ctx.lineWidth = i === 0 ? 1.6 : 1;
    for (let g = 0; g < gaps; g++) {
      const a = (g / gaps) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + (Math.PI * 2 * (0.62 + rand() * 0.3)) / gaps);
      ctx.stroke();
    }
    const ticks = 12 + Math.floor(rand() * 5) * 6;
    for (let t = 0; t < ticks; t++) {
      const a = (t / ticks) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
      ctx.lineTo(Math.cos(a) * (r + (t % 3 ? 5 : 9)), Math.sin(a) * (r + (t % 3 ? 5 : 9)));
      ctx.stroke();
    }
  }
  // Rune glyphs: three deterministic strokes on a 3x4 lattice
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.4;
  const glyphs = 6 + Math.floor(rand() * 4);
  for (let g = 0; g < glyphs; g++) {
    ctx.save();
    ctx.rotate((g / glyphs) * Math.PI * 2);
    ctx.translate(0, -64);
    ctx.beginPath();
    for (let s = 0; s < 4; s++) ctx.lineTo((Math.floor(rand() * 3) - 1) * 3, (Math.floor(rand() * 4) - 1.5) * 3);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const canvasCache = new Map<string, HTMLCanvasElement>();
/** Draws the 240x160 artwork for a card. The same id and tags always give the same pixels. */
export function renderCardArtToCanvas(cardDefId: string, tags: readonly Tag[]): HTMLCanvasElement {
  const cached = canvasCache.get(cardDefId);
  if (cached) return cached;
  const [canvas, ctx] = newCanvas(ART_W, ART_H);
  const rand = mulberry32(hashString(cardDefId));
  const p = ELEMENT_PALETTE[elementOf(tags)];
  // 1. Backdrop
  const cx = ART_W / 2 + (rand() - 0.5) * 50;
  const bg = ctx.createRadialGradient(cx, ART_H * 0.45, 8, cx, ART_H * 0.5, 165);
  bg.addColorStop(0, p.core);
  bg.addColorStop(0.42, p.mid);
  bg.addColorStop(1, p.edge);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ART_W, ART_H);
  // Jagged horizon keeps the foreground grounded
  ctx.fillStyle = p.edge;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, ART_H);
  for (let x = 0; x <= ART_W; x += 14) ctx.lineTo(x, ART_H - 16 - rand() * 26);
  ctx.lineTo(ART_W, ART_H);
  ctx.fill();
  ctx.globalAlpha = 1;
  // 2 and 3. Rune ring, then silhouette
  ctx.save();
  ctx.translate(ART_W / 2, ART_H / 2);
  runeRing(ctx, p, rand);
  const size = 0.92 + rand() * 0.16;
  ctx.scale(rand() < 0.4 ? -size : size, size);
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  drawMotif(ctx, motifFor(tags, rand), p, rand);
  ctx.restore();
  // Sparks
  for (let i = 0; i < 16; i++) glow(ctx, rand() * ART_W, rand() * ART_H, 1.5 + rand() * 3, p.spark, 0.7);
  // 4. Grain and vignette
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = ctx.createPattern(noiseTile(), 'repeat') ?? '#000';
  ctx.fillRect(0, 0, ART_W, ART_H);
  ctx.globalAlpha = 1;
  const v = ctx.createRadialGradient(ART_W / 2, ART_H / 2, 50, ART_W / 2, ART_H / 2, 150);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,.78)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, ART_W, ART_H);
  canvasCache.set(cardDefId, canvas);
  return canvas;
}

const urlCache = new Map<string, string>();
/** Same artwork as a data URL for use in CSS or <img>. Encoded once per card. */
export function cardArtUrl(cardDefId: string, tags: readonly Tag[]): string {
  let url = urlCache.get(cardDefId);
  if (!url) urlCache.set(cardDefId, (url = renderCardArtToCanvas(cardDefId, tags).toDataURL('image/png')));
  return url;
}
