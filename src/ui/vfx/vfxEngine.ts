import type { AilmentId, DamageType } from '../../engine/types';

export const POOL_SIZE = 256;
type Kind = 'slash' | 'ring' | 'shard' | 'ember' | 'bubble' | 'bolt' | 'vortex' | 'text' | 'ash' | 'spark';
interface Particle {
  live: boolean;
  kind: Kind;
  x: number; y: number;
  /** Second anchor for bolts and arcs. */
  x2: number; y2: number;
  vx: number; vy: number;
  gravity: number;
  age: number; delay: number; life: number;
  size: number; rot: number; spin: number;
  color: string;
  text: string;
  seed: number;
  crit: boolean;
}
const blank = (): Particle => ({ live: false, kind: 'spark', x: 0, y: 0, x2: 0, y2: 0, vx: 0, vy: 0, gravity: 0, age: 0, delay: 0, life: 1, size: 1, rot: 0, spin: 0, color: '#fff', text: '', seed: 0, crit: false });

export const DAMAGE_COLOR: Record<DamageType, string> = { Physical: '#f0e2c8', Fire: '#ff9a4a', Cold: '#9fe6ff', Lightning: '#ffe36a', Chaos: '#c88aff' };
export const AILMENT_COLOR: Record<AilmentId, string> = { stun: '#ffd24a', freeze: '#8fe4ff', electrocute: '#7fe8ff', ignite: '#ff8a3a', bleed: '#e0504a', poison: '#7ddb6a', doom: '#c88aff' };
export interface Point { x: number; y: number }

const FIRE = [[255, 242, 166], [255, 107, 26], [74, 20, 12]] as const;
function fireColor(k: number): string {
  const [a, b, f] = k < 0.5 ? [FIRE[0], FIRE[1], k * 2] : [FIRE[1], FIRE[2], (k - 0.5) * 2];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`;
}

/**
 * Combat effects on one transparent canvas. A fixed pool of 256 particle objects is recycled; when it is
 * full, the oldest effect is replaced, so nothing is allocated per frame and nothing can pile up.
 */
export class VfxEngine {
  private readonly pool: Particle[] = Array.from({ length: POOL_SIZE }, blank);
  private cursor = 0;
  private raf = 0;
  private last = 0;
  private shakeLeft = 0;
  private readonly ctx: CanvasRenderingContext2D;
  /** Playback rate, tied to the game speed setting. */
  speed = 1;
  reducedMotion = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onShake: (x: number, y: number) => void) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  get liveCount(): number { return this.pool.reduce((n, p) => n + (p.live ? 1 : 0), 0); }

  resize(width: number, height: number, dpr: number): void {
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const p of this.pool) p.live = false;
  }

  private spawn(kind: Kind, x: number, y: number, o: Partial<Particle> = {}): void {
    let i = 0;
    while (i < POOL_SIZE && this.pool[(this.cursor + i) % POOL_SIZE].live) i++;
    const p = this.pool[(this.cursor + (i % POOL_SIZE)) % POOL_SIZE];
    this.cursor = (this.cursor + i + 1) % POOL_SIZE;
    Object.assign(p, { live: true, kind, x, y, x2: x, y2: y, vx: 0, vy: 0, gravity: 0, age: 0, delay: 0, life: 300, size: 4, rot: 0, spin: 0, color: '#fff', text: '', seed: Math.random() * 1000, crit: false }, o);
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private burst(kind: Kind, n: number, at: Point, speed: [number, number], o: (i: number, a: number) => Partial<Particle>): void {
    const count = this.reducedMotion ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed[0] + Math.random() * (speed[1] - speed[0]);
      this.spawn(kind, at.x, at.y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, ...o(i, a) });
    }
  }

  /* ---- public effects ---- */
  slash(at: Point, color = '#fff2d8'): void {
    const flip = Math.random() < 0.5 ? -1 : 1;
    this.spawn('slash', at.x - 62, at.y - 40 * flip, { x2: at.x + 62, y2: at.y + 40 * flip, life: 180, size: 13, color, seed: flip * (34 + Math.random() * 20) });
    this.burst('spark', 6, at, [90, 260], () => ({ life: 220, size: 2.2, color, gravity: 400 }));
  }
  slam(at: Point, color = '#e0b070'): void {
    for (let i = 0; i < 3; i++) this.spawn('ring', at.x, at.y + 62, { delay: i * 70, life: 420, size: 120 + i * 26, color });
    for (let i = 0; i < (this.reducedMotion ? 3 : 11); i++) this.spawn('shard', at.x + (Math.random() - 0.5) * 110, at.y + 58, { vx: (Math.random() - 0.5) * 190, vy: -230 - Math.random() * 250, gravity: 1000, life: 620, size: 6 + Math.random() * 8, spin: (Math.random() - 0.5) * 14, color: '#7d6a58' });
    this.shake(100);
  }
  shatter(at: Point): void {
    this.burst('shard', 14, at, [150, 360], () => ({ gravity: 620, life: 560, size: 8 + Math.random() * 8, spin: (Math.random() - 0.5) * 12, color: '#bff0ff' }));
  }
  lightning(from: Point, to: Point): void {
    for (let i = 0; i < 2; i++) this.spawn('bolt', from.x, from.y, { x2: to.x, y2: to.y, life: 150, delay: i * 30, size: i ? 2 : 4, color: i ? '#ffffff' : '#8fd8ff' });
    this.burst('spark', 8, to, [110, 300], () => ({ life: 240, size: 2, color: '#ffe36a' }));
  }
  fire(at: Point): void {
    for (let i = 0; i < (this.reducedMotion ? 5 : 16); i++) this.spawn('ember', at.x + (Math.random() - 0.5) * 70, at.y + 30 + (Math.random() - 0.5) * 50, { vx: (Math.random() - 0.5) * 40, vy: -70 - Math.random() * 130, life: 480 + Math.random() * 380, delay: Math.random() * 120, size: 4 + Math.random() * 7 });
  }
  chaos(at: Point, color = '#b06af0'): void {
    for (let i = 0; i < (this.reducedMotion ? 4 : 12); i++) this.spawn('bubble', at.x + (Math.random() - 0.5) * 80, at.y + 30 + (Math.random() - 0.5) * 40, { vy: -50 - Math.random() * 90, life: 560 + Math.random() * 300, delay: Math.random() * 140, size: 3 + Math.random() * 8, color: i % 2 ? color : '#6fdc7a' });
  }
  doomExecute(at: Point): void {
    this.spawn('vortex', at.x, at.y, { life: 620, size: 100, color: '#a04af0' });
    this.shake(100);
  }
  ash(at: Point): void {
    for (let i = 0; i < (this.reducedMotion ? 6 : 22); i++) this.spawn(i % 3 ? 'ash' : 'ember', at.x + (Math.random() - 0.5) * 90, at.y + 60 - Math.random() * 120, { vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 110, life: 600 + Math.random() * 500, size: 2 + Math.random() * 4, color: '#8a7f78' });
  }
  /** Floating combat text on a parabola. Crits are 1.45x, gold and exclaimed. */
  text(at: Point, text: string, o: { color?: string; crit?: boolean; small?: boolean; delay?: number } = {}): void {
    this.spawn('text', at.x + (Math.random() - 0.5) * 26, at.y, {
      text: o.crit ? `${text}!` : text, crit: o.crit ?? false, color: o.crit ? '#ffd24a' : (o.color ?? '#fff'), size: (o.small ? 15 : 25) * (o.crit ? 1.45 : 1),
      vx: (Math.random() - 0.5) * 70, vy: -190, gravity: 330, life: o.small ? 1000 : 900, delay: o.delay ?? 0,
    });
  }
  hit(type: DamageType, from: Point, at: Point, o: { melee?: boolean; slam?: boolean; crit?: boolean } = {}): void {
    if (o.slam) this.slam(at);
    if (type === 'Cold') this.shatter(at);
    else if (type === 'Lightning') this.lightning(from, at);
    else if (type === 'Fire') this.fire(at);
    else if (type === 'Chaos') this.chaos(at);
    else if (!o.slam) this.slash(at);
    if (o.melee && type !== 'Physical') this.slash(at, DAMAGE_COLOR[type]);
    if (o.crit) this.shake(80);
  }
  shake(ms: number): void {
    if (!this.reducedMotion) this.shakeLeft = Math.max(this.shakeLeft, ms);
  }

  /* ---- frame loop: runs only while something is alive ---- */
  private readonly frame = (now: number): void => {
    const dt = Math.min(50, now - this.last) * this.speed;
    this.last = now;
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore();
    let alive = false;
    for (const p of this.pool) {
      if (!p.live) continue;
      if (p.delay > 0) { p.delay -= dt; alive = true; continue; }
      p.age += dt;
      if (p.age >= p.life) { p.live = false; continue; }
      const s = dt / 1000;
      p.vy += p.gravity * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.rot += p.spin * s;
      this.draw(p, p.age / p.life);
      alive = true;
    }
    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const m = this.shakeLeft > 0 ? 6 : 0;
      this.onShake((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m);
      if (this.shakeLeft <= 0) this.onShake(0, 0);
      alive = true;
    }
    this.raf = alive ? requestAnimationFrame(this.frame) : 0;
  };

  private draw(p: Particle, k: number): void {
    const c = this.ctx;
    c.save();
    c.globalAlpha = 1 - k;
    switch (p.kind) {
      case 'slash': {
        const mx = (p.x + p.x2) / 2 + p.seed;
        const my = (p.y + p.y2) / 2 - p.seed;
        c.lineCap = 'round';
        for (const [w, col] of [[p.size, p.color], [p.size * 0.4, '#fff']] as const) {
          c.strokeStyle = col;
          c.lineWidth = w * (1 - k);
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.quadraticCurveTo(mx, my, p.x2, p.y2);
          c.stroke();
        }
        break;
      }
      case 'ring':
        c.strokeStyle = p.color;
        c.lineWidth = 6 * (1 - k);
        c.beginPath();
        c.ellipse(p.x, p.y, p.size * k + 4, (p.size * k + 4) * 0.3, 0, 0, Math.PI * 2);
        c.stroke();
        break;
      case 'shard':
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = p.color;
        c.beginPath();
        c.moveTo(p.size, 0);
        c.lineTo(-p.size * 0.6, p.size * 0.45);
        c.lineTo(-p.size * 0.5, -p.size * 0.5);
        c.fill();
        break;
      case 'ember':
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = fireColor(k);
        c.beginPath();
        c.arc(p.x + Math.sin(p.seed + p.age / 130) * 5, p.y, p.size * (1 - k * 0.6), 0, Math.PI * 2);
        c.fill();
        break;
      case 'bubble':
        c.strokeStyle = p.color;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(p.x + Math.sin(p.seed + p.age / 170) * 6, p.y, p.size * (0.6 + k * 0.7), 0, Math.PI * 2);
        c.stroke();
        break;
      case 'bolt':
        c.globalAlpha = Math.floor(p.age / 34) % 2 === 1 ? 0.35 : 1; // three quick flashes
        c.strokeStyle = p.color;
        c.lineWidth = p.size;
        c.shadowColor = '#7fd4ff';
        c.shadowBlur = 16;
        c.beginPath();
        jag(c, p.x, p.y, p.x2, p.y2, 4, 46);
        c.stroke();
        break;
      case 'vortex': {
        const r = p.size * (1 - k);
        c.globalAlpha = Math.min(1, k * 4) * (1 - k * 0.4);
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r + 1);
        g.addColorStop(0, '#050208');
        g.addColorStop(0.6, 'rgba(40,10,64,.9)');
        g.addColorStop(1, 'rgba(160,74,240,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(p.x, p.y, r + 1, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = p.color;
        c.lineWidth = 3;
        for (let a = 0; a < 4; a++) {
          c.beginPath();
          for (let i = 0; i <= 14; i++) {
            const q = i / 14;
            const ang = a * 1.571 + q * 3 + k * 9;
            c.lineTo(p.x + Math.cos(ang) * r * q, p.y + Math.sin(ang) * r * q);
          }
          c.stroke();
        }
        break;
      }
      case 'ash':
        c.fillStyle = p.color;
        c.fillRect(p.x + Math.sin(p.seed + p.age / 150) * 7, p.y, p.size, p.size);
        break;
      case 'spark':
        c.strokeStyle = p.color;
        c.lineWidth = p.size;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        c.stroke();
        break;
      case 'text': {
        const pop = p.crit ? 1 + Math.max(0, 0.35 - k) : 1 + Math.max(0, 0.18 - k);
        c.globalAlpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
        c.font = `700 ${p.size * pop}px "JetBrains Mono", monospace`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 5;
        c.lineJoin = 'round';
        c.strokeStyle = 'rgba(8,5,8,.9)';
        c.strokeText(p.text, p.x, p.y);
        c.fillStyle = p.color;
        c.fillText(p.text, p.x, p.y);
        break;
      }
    }
    c.restore();
  }
}

/** Midpoint displacement: each subdivision halves the segment and its sideways offset. */
function jag(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, depth: number, spread: number): void {
  const walk = (ax: number, ay: number, bx: number, by: number, d: number, s: number): void => {
    if (d === 0) { c.lineTo(bx, by); return; }
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const off = (Math.random() - 0.5) * s;
    const mx = (ax + bx) / 2 - ((by - ay) / len) * off;
    const my = (ay + by) / 2 + ((bx - ax) / len) * off;
    walk(ax, ay, mx, my, d - 1, s / 2);
    walk(mx, my, bx, by, d - 1, s / 2);
  };
  c.moveTo(x1, y1);
  walk(x1, y1, x2, y2, depth, spread * 2);
}
