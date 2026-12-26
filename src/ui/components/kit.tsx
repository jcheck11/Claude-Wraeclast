import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { synth } from '../../audio/synth';
import { Icon } from './icons';

/* ---- Tooltips ---- */

interface TipState { rect: DOMRect | null; content: ReactNode }
const useTip = create<TipState>(() => ({ rect: null, content: null }));
let tipOwner: Element | null = null;
export const hideTip = (): void => {
  tipOwner = null;
  useTip.setState({ rect: null, content: null });
};
/** Shows `content` beside its children on hover or keyboard focus. */
export function Tip({ content, children, className, as = 'span' }: { content: ReactNode; children: ReactNode; className?: string; as?: 'span' | 'div' }) {
  const ref = useRef<HTMLDivElement>(null);
  const show = (): void => {
    if (!ref.current || !content) return;
    tipOwner = ref.current;
    useTip.setState({ rect: ref.current.getBoundingClientRect(), content });
  };
  const hide = (): void => { if (tipOwner === ref.current) hideTip(); };
  // Keep an open tip in step with changing content, and never leave one behind.
  useEffect(() => { if (tipOwner && tipOwner === ref.current) useTip.setState({ content }); });
  useEffect(() => { const el = ref.current; return () => { if (tipOwner === el) hideTip(); }; }, []);
  const Tag = as;
  return <Tag ref={ref as never} className={className ?? 'inline-flex'} onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}>{children}</Tag>;
}
export function TipLayer() {
  const { rect, content } = useTip();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (!rect || !ref.current) return setPos(null);
    const { width, height } = ref.current.getBoundingClientRect();
    const pad = 8;
    const x = Math.max(pad, Math.min(innerWidth - width - pad, rect.left + rect.width / 2 - width / 2));
    const above = rect.top - height - 6;
    const y = above >= pad ? above : Math.min(innerHeight - height - pad, rect.bottom + 6);
    setPos({ x, y });
  }, [rect, content]);
  if (!rect || !content) return null;
  return createPortal(
    <div ref={ref} role="tooltip" className="panel pointer-events-none fixed z-[100] empty:hidden max-w-[300px] px-3 py-2 text-[12.5px] shadow-xl shadow-black/70" style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, visibility: pos ? 'visible' : 'hidden', background: '#0f0d13' }}>{content}</div>,
    document.body,
  );
}
export const TipText = ({ title, children, color }: { title: string; children?: ReactNode; color?: string }) => (
  <div><div className="font-semibold" style={{ color: color ?? 'var(--color-gold)' }}>{title}</div>{children && <div className="text-bone/90">{children}</div>}</div>
);

/* ---- Buttons and dialogs ---- */

export function Btn({ primary, on, className = '', onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; on?: boolean }) {
  return <button type="button" className={`btn ${primary ? 'btn-primary' : ''} ${on ? 'btn-on' : ''} ${className}`} aria-pressed={on} onClick={(e) => { synth.play('ui_click'); onClick?.(e); }} {...rest} />;
}

/** Modal frame with focus containment. Escape is handled centrally in App. */
export function Modal({ title, onClose, children, width = 'min(1240px, 96vw)', height, footer, aside, phase }: { /** Part of the run: leaves the top bar visible and usable. */ phase?: boolean; title: string; onClose?: () => void; children: ReactNode; width?: string; height?: string; footer?: ReactNode; aside?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => before?.focus?.();
  }, []);
  const trap = (e: React.KeyboardEvent): void => {
    if (phase || e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, [tabindex="0"]')];
    if (items.length === 0) return e.preventDefault();
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey ? document.activeElement === first || document.activeElement === ref.current : document.activeElement === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };
  return (
    <div className={`anim-fade inset-0 flex items-center justify-center p-4 ${phase ? 'absolute z-20 bg-black/65' : 'fixed z-40 bg-black/75'}`} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} role="dialog" aria-modal={!phase} aria-label={title} tabIndex={-1} onKeyDown={trap} className="panel anim-rise flex max-h-full flex-col shadow-2xl shadow-black outline-none" style={{ width, height }}>
        <header className="flex min-h-12 items-center gap-4 border-b border-seam px-5 py-2">
          <h2 className="text-[19px] font-bold text-bone">{title}</h2>
          <div className="ml-auto flex items-center gap-3">{aside}</div>
          {onClose && <button type="button" aria-label="Close" className="grid size-8 place-items-center rounded text-ash hover:bg-slab hover:text-bone" onClick={onClose}><Icon name="close" /></button>}
        </header>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-3 border-t border-seam px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

/** Small yes/no question on top of another screen. */
export function Confirm({ title, body, yes, danger = true, onYes, onNo }: { title: string; body: ReactNode; yes: string; danger?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="anim-fade fixed inset-0 z-[60] grid place-items-center bg-black/70" role="alertdialog" aria-label={title} data-confirm>
      <div className="panel anim-rise w-[min(430px,92vw)] p-5" style={danger ? { borderColor: '#7c2b28' } : undefined}>
        <h3 className="mb-2 text-[17px] font-bold">{title}</h3>
        <div className="mb-5 text-ash">{body}</div>
        <div className="flex justify-end gap-3"><Btn autoFocus onClick={onNo}>Cancel</Btn><Btn primary data-yes onClick={onYes}>{yes}</Btn></div>
      </div>
    </div>
  );
}

/* ---- Meters ---- */

export function Bar({ value, max, color, height = 12, label, ghost, after, title }: { value: number; max: number; color: string; height?: number; label?: ReactNode; /** Value after the previewed action. */ after?: number; ghost?: string; title?: string }) {
  const pct = (v: number): number => (max <= 0 ? 0 : Math.max(0, Math.min(100, (v / max) * 100)));
  const now = pct(value);
  const next = after === undefined ? now : pct(after);
  return (
    <div className="relative w-full overflow-hidden rounded-[3px] border border-black bg-[#0a090c]" style={{ height }} role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-label={title}>
      <div className="absolute inset-y-0 left-0 transition-[width] duration-150" style={{ width: `${Math.min(now, next)}%`, background: color, boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25)' }} />
      {next !== now && <div className="anim-pulse absolute inset-y-0" style={{ left: `${Math.min(now, next)}%`, width: `${Math.abs(now - next)}%`, background: ghost ?? '#fff3c4' }} />}
      {label !== undefined && <div className="num absolute inset-0 flex items-center justify-center text-[11px] font-bold leading-none text-white" style={{ textShadow: '0 1px 2px #000, 0 0 3px #000' }}>{label}</div>}
    </div>
  );
}
