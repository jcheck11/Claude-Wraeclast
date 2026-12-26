import { useEffect, useRef } from 'react';
import type { SpriteSpec } from '../../engine/types';
import { ACTION_MS, drawEntity, SPRITE_H, SPRITE_W, spriteScale, type SpriteAction, type SpritePose } from '../art/entitySprites';

/* One animation clock drives every sprite on screen. */
type Draw = (now: number) => void;
const active = new Set<Draw>();
let raf = 0;
const tick = (now: number): void => {
  for (const d of active) d(now);
  raf = active.size > 0 ? requestAnimationFrame(tick) : 0;
};
function subscribe(d: Draw): () => void {
  active.add(d);
  if (!raf) raf = requestAnimationFrame(tick);
  return () => { active.delete(d); };
}

const actions = new Map<string, { action: Exclude<SpriteAction, 'none'>; at: number }>();
/** Starts an attack, hit or death animation on the sprite with this entity id. */
export function playSprite(id: string, action: Exclude<SpriteAction, 'none'>): void {
  if (actions.get(id)?.action !== 'death') actions.set(id, { action, at: performance.now() });
}
export const clearSprites = (): void => actions.clear();

interface Props { id: string; seedId: string; spec: SpriteSpec; /** CSS height of a scale 1 sprite in px. */ size: number; flip?: boolean; pose?: Partial<Pick<SpritePose, 'frozen' | 'stunned' | 'electrocuted' | 'rareElite'>>; speed?: number }
export function Sprite({ id, seedId, spec, size, flip, pose, speed = 1 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ pose, speed });
  live.current = { pose, speed };
  const h = Math.round(size * spriteScale(spec));
  const w = Math.round((h * SPRITE_W) / SPRITE_H);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const k = canvas.height / SPRITE_H;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return subscribe((now) => {
      const a = actions.get(id);
      const ms = a ? (now - a.at) * live.current.speed : 0;
      const over = a && a.action !== 'death' && ms > ACTION_MS[a.action];
      if (over) actions.delete(id);
      const p = live.current.pose;
      drawEntity(ctx, seedId, spec, {
        action: a && !over ? a.action : 'none', actionMs: ms, frozen: p?.frozen ?? false, stunned: p?.stunned ?? false, electrocuted: p?.electrocuted ?? false, rareElite: p?.rareElite ?? false,
      }, now);
    });
  }, [id, seedId, spec, w, h]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none max-w-none" style={{ width: w, height: h, transform: flip ? 'scaleX(-1)' : undefined }} />;
}
