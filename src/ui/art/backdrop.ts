import { hashString, mulberry32 } from '../../engine/rng';
import { BIOMES } from '../../content/enemies';

export type BiomeKey = keyof typeof BIOMES;
const cache = new Map<string, string>();

/** One painted scene per biome: sky, three depths of silhouettes and ground fog. Drawn once, reused as a data URL. */
export function backdropUrl(key: BiomeKey): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1280;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const b = BIOMES[key];
  const rand = mulberry32(hashString(`biome|${key}`));
  const mix = (a: string, d: string, k: number): string => {
    const p = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [p(a), p(d)];
    return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
  };
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix(b.sky, '#000000', 0.45));
  sky.addColorStop(0.36, b.sky);
  sky.addColorStop(0.5, mix(b.sky, b.accent, 0.3));
  sky.addColorStop(0.55, b.ground);
  sky.addColorStop(1, '#050406');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  // Light source
  const lx = key === '3A' ? W * 0.5 : W * (0.25 + rand() * 0.5);
  const sun = c.createRadialGradient(lx, 260, 10, lx, 260, 430);
  sun.addColorStop(0, b.accent);
  sun.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha = key === '3A' ? 0.5 : 0.24;
  c.fillStyle = sun;
  c.fillRect(0, 0, W, H);
  c.globalAlpha = 1;
  if (key === '3A') { c.fillStyle = mix(b.accent, '#8a1a12', 0.45); c.beginPath(); c.arc(lx, 170, 66, 0, Math.PI * 2); c.fill(); }

  const horizon = 372;
  for (let layer = 0; layer < 3; layer++) {
    const color = mix(mix(b.sky, b.accent, 0.12), '#060508', 0.35 + layer * 0.27);
    const base = horizon + layer * 14;
    const k = 0.6 + layer * 0.35;
    c.fillStyle = color;
    c.strokeStyle = color;
    c.fillRect(0, base, W, H - base);
    const n = 13 - layer * 3;
    for (let i = 0; i < n; i++) {
      const x = ((i + rand() * 0.8) / n) * W;
      const h = (80 + rand() * 135) * k;
      c.save();
      c.translate(x, base + 4);
      switch (key) {
        case '1A': // standing stones and dead trees
          if (rand() < 0.55) {
            c.rotate((rand() - 0.5) * 0.24);
            const w = (18 + rand() * 20) * k;
            c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * 0.8, -h * 0.7); c.quadraticCurveTo(0, -h * 0.92, w * 0.7, -h * 0.72); c.lineTo(w, 0); c.fill();
          } else branch(c, 0, 0, -Math.PI / 2, h * 0.42, 9 * k, 5, rand);
          break;
        case '1B': { // drowned arches and rib cages
          const w = (46 + rand() * 40) * k;
          if (rand() < 0.6) { c.lineWidth = 15 * k; c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h * 0.6); c.arc(0, -h * 0.6, w, Math.PI, 0); c.lineTo(w, 0); c.stroke(); } else for (let r = 0; r < 5; r++) { c.lineWidth = 6 * k; c.beginPath(); c.moveTo(r * 17 * k, 0); c.quadraticCurveTo(r * 17 * k - 42 * k, -h * 0.5, r * 17 * k + 14 * k, -h * 0.75); c.stroke(); }
          break;
        }
        case '2A': { // burnt spires
          const w = (24 + rand() * 36) * k;
          c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * 0.3, -h * 0.65); c.lineTo(-w * 0.1, -h * 0.58); c.lineTo(w * 0.12, -h); c.lineTo(w * 0.35, -h * 0.5); c.lineTo(w, 0); c.fill();
          break;
        }
        case '2B': { // chimneys, tanks and gears
          const w = (16 + rand() * 22) * k;
          c.fillRect(-w, -h, w * 2, h); c.fillRect(-w * 1.25, -h, w * 2.5, 9 * k);
          if (rand() < 0.6) { const r = 34 * k; c.beginPath(); for (let t = 0; t < 24; t++) { const a = (t / 24) * Math.PI * 2; const q = t % 4 < 2 ? r : r * 0.8; c.lineTo(w * 2 + Math.cos(a) * q, -h * 0.35 + Math.sin(a) * q); } c.fill(); }
          c.fillRect(0, -h * 0.4, 110 * k, 9 * k);
          break;
        }
        case '3A': { // stepped temples
          const steps = 5;
          for (let s = 0; s < steps; s++) { const w = (86 - s * 15) * k; c.fillRect(-w, (-(s + 1) * h) / steps, w * 2, h / steps + 1); }
          c.fillRect(-14 * k, -h - 24 * k, 28 * k, 26 * k);
          break;
        }
        case '3B': { // floating fragments of staircase
          c.translate(0, -30 - rand() * 200 * (1 - layer * 0.25));
          c.rotate((rand() - 0.5) * 0.7);
          const s = 15 * k;
          for (let t = 0; t < 6; t++) c.fillRect(t * s, -t * s * 0.7, s * 1.5, s * 0.75);
          c.beginPath(); c.moveTo(0, 8 * k); c.lineTo(s * 7, -s * 3.4); c.lineTo(s * 3.6, s * 3); c.fill();
          break;
        }
      }
      c.restore();
    }
    const fog = c.createLinearGradient(0, base - 70, 0, base + 60);
    fog.addColorStop(0, 'rgba(0,0,0,0)');
    fog.addColorStop(1, b.accent);
    c.globalAlpha = 0.075;
    c.fillStyle = fog;
    c.fillRect(0, base - 70, W, 130);
    c.globalAlpha = 1;
  }
  // Floor texture
  const floor = c.createLinearGradient(0, horizon + 20, 0, H);
  floor.addColorStop(0, mix(b.ground, b.accent, 0.2));
  floor.addColorStop(0.45, mix(b.ground, b.accent, 0.07));
  floor.addColorStop(1, '#050406');
  c.fillStyle = floor;
  c.fillRect(0, horizon + 40, W, H);
  c.strokeStyle = 'rgba(0,0,0,.35)';
  c.lineWidth = 2;
  for (let i = 0; i < 46; i++) { const y = horizon + 48 + rand() ** 1.5 * 290; const x = rand() * W; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + rand() * 120, y + (rand() - 0.5) * 8); c.stroke(); }
  // Motes
  c.fillStyle = b.accent;
  for (let i = 0; i < 60; i++) { c.globalAlpha = 0.12 + rand() * 0.4; c.beginPath(); c.arc(rand() * W, rand() * 560, 0.6 + rand() * 1.8, 0, Math.PI * 2); c.fill(); }
  c.globalAlpha = 1;
  const url = canvas.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}

function branch(c: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, w: number, depth: number, rand: () => number): void {
  if (depth === 0 || w < 0.6) return;
  const x2 = x + Math.cos(a) * len;
  const y2 = y + Math.sin(a) * len;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
  for (const d of [-1, 1]) branch(c, x2, y2, a + d * (0.3 + rand() * 0.5), len * (0.58 + rand() * 0.22), w * 0.62, depth - 1, rand);
}
