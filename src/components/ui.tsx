import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx, highlightParts } from '../lib/utils';
import type { Meta } from '../lib/types';
import { ROLE_META, type Role } from '../lib/types';
import { useStore } from '../lib/store';
import { IcX, IcCheck, IcAlert } from './icons';

/* ── scroll reveal ── */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); ob.disconnect(); } }, { threshold: 0.05 });
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return (
    <div ref={ref} className={cx('reveal', inView && 'is-in', className)} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  );
}

/* ── count-up number ── */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [n, setN] = useState(value);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const dur = 420;
    const from = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      setN(Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={cx('tabular-nums', className)}>{n}</span>;
}

/* ── status label (text-first, colour-assisted) ── */
export function Chip({ meta, label, className }: { meta: Meta; label?: string; className?: string }) {
  return (
    <span className={cx('chip', meta.chip, className)}>
      <span className={cx('dot', meta.dot)} aria-hidden="true" />
      {label ?? meta.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return <span className={cx('chip capitalize', ROLE_META[role])}>{role}</span>;
}

export function Avatar({ name, color, size = 28, className, photo }: { name: string; color: string; size?: number; className?: string; photo?: string }) {
  const ini = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  return (
    <span
      className={cx('inline-flex items-center justify-center rounded-full font-display font-semibold text-white shrink-0 overflow-hidden select-none', className)}
      style={{ width: size, height: size, background: color, fontSize: Math.max(10, Math.round(size * 0.36)) }}
      title={name}
    >
      {photo && /^data:image\/(jpeg|png|webp);base64,/.test(photo) ? <img src={photo} alt="" className="w-full h-full rounded-full object-cover" /> : ini}
    </span>
  );
}

function useEscape(open: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);
}

/* ── overlay primitives ── */
export function Modal({ open, onClose, title, subtitle, children, footer, w = 'max-w-xl' }: {
  open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: React.ReactNode;
  children: React.ReactNode; footer?: React.ReactNode; w?: string;
}) {
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="absolute inset-0 bg-[#0d0c1a]/50 backdrop-blur-[2px] anim-fade" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
        className={cx('relative bg-card border border-line rounded-t-lg sm:rounded-[8px] shadow-2xl w-full anim-pop flex flex-col max-h-[92vh] max-h-[92dvh]', w)}>
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-[16px] text-ink leading-snug tracking-[-0.015em]">{title}</h3>
            {subtitle && <p className="text-[12.5px] text-ink-faint mt-1 leading-snug">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="btn-ghost btn-sm !px-1.5" aria-label="Close dialog"><IcX size={15} /></button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-6 py-3.5 border-t border-line flex items-center justify-end gap-2 bg-paper rounded-b-[8px] pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, subtitle, children, w = 'max-w-md', footer }: {
  open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: React.ReactNode;
  children: React.ReactNode; w?: string; footer?: React.ReactNode;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-[#0d0c1a]/38 backdrop-blur-[1px] anim-fade" onClick={onClose} />
      <div className={cx('absolute right-0 top-0 bottom-0 w-full bg-card border-l border-line shadow-2xl anim-slide-left flex flex-col', w)}>
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line shrink-0">
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-[16px] text-ink leading-snug tracking-[-0.015em]">{title}</h3>
            {subtitle && <p className="text-[12.5px] text-ink-faint mt-1 leading-snug">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="btn-ghost btn-sm !px-1.5 shrink-0" aria-label="Close panel"><IcX size={15} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="px-6 py-3.5 border-t border-line bg-paper shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = 'Confirm', tone = 'danger' }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: React.ReactNode;
  confirmLabel?: string; tone?: 'danger' | 'primary';
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} w="max-w-md"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className={tone === 'danger' ? 'btn-danger' : 'btn-primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
        </>
      }>
      <div className="flex gap-3 text-[13.5px] text-ink-soft leading-relaxed">
        <span className={cx('mt-0.5 shrink-0', tone === 'danger' ? 'text-clay-600' : 'text-pine-600')}><IcAlert size={18} /></span>
        <div>{body}</div>
      </div>
    </Modal>
  );
}

/* ── empty state ── */
export function EmptyState({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-11 h-11 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-ink-soft mb-3.5">{icon}</div>
      <h4 className="font-display font-semibold text-[15px] text-ink tracking-tight">{title}</h4>
      <p className="text-[13px] text-ink-faint mt-1.5 max-w-sm leading-relaxed">{body}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

/* ── form helpers ── */
export function Field({ label, req, children, hint, error }: { label: string; req?: boolean; children: React.ReactNode; hint?: string; error?: string }) {
  return (
    <div>
      <label className="label">{label}{req && <span className="text-clay-600 ml-0.5">*</span>}</label>
      {children}
      {hint && !error && <p className="text-[11.5px] text-ink-faint mt-1">{hint}</p>}
      {error && <p className="text-[11.5px] text-clay-600 font-medium mt-1">{error}</p>}
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: React.ReactNode }[] }) {
  return (
    <div className="inline-flex bg-surface-elevated border border-line rounded-[6px] p-0.5 gap-0.5">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={cx('px-3 h-7 rounded-[4px] text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
            value === o.v ? 'bg-card text-ink border border-line' : 'text-ink-faint hover:text-ink border border-transparent')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={cx('relative w-9 h-5 rounded-full transition-colors duration-200 shrink-0 cursor-pointer',
        checked ? 'bg-pine-600' : 'bg-line border border-control/40',
        disabled && 'opacity-40 cursor-not-allowed')}
      role="switch" aria-checked={checked}
    >
      <span className={cx('absolute left-0 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-200', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex items-center gap-1 border-b border-line overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={cx('relative px-3.5 py-2.5 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors',
            active === t.id ? 'text-ink font-semibold' : 'text-ink-faint hover:text-ink')}>
          {t.label}
          {typeof t.count === 'number' && (
            <span className={cx('ml-1.5 text-[11px] font-mono tabular-nums', active === t.id ? 'text-pine-600' : 'text-ink-faint')}>
              {t.count}
            </span>
          )}
          {active === t.id && <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-pine-600 rounded-full" />}
        </button>
      ))}
    </div>
  );
}

/* ── page head — Direction 03 editorial masthead ── */
export function PageHead({ kicker, title, sub, children }: { kicker?: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-5 pb-6 mb-7 border-b border-line">
      <div className="min-w-0">
        {kicker && <p className="cx-overline mb-2.5">{kicker}</p>}
        <h1 className="font-editorial font-medium text-[clamp(30px,3.6vw,46px)] leading-[1.04] text-ink tracking-[-0.04em] text-balance">{title}</h1>
        {sub && <p className="text-[13px] text-ink-soft mt-2.5 max-w-2xl leading-[1.7]">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{children}</div>}
    </div>
  );
}

/* ── key/value ── */
export function KV({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 border-b border-line-soft last:border-0">
      <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-faint shrink-0">{k}</span>
      <span className={cx('text-[13px] text-ink text-right min-w-0 break-words', mono && 'ref')}>{v}</span>
    </div>
  );
}

/* ── highlight ── */
export function Hi({ text, q }: { text: string; q?: string }) {
  if (!q) return <>{text}</>;
  return (
    <>
      {highlightParts(text, q).map((p, i) => (p.hit ? <mark key={i} className="bg-brass-100 text-inherit rounded-[2px] px-px">{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>))}
    </>
  );
}

/* ── toasts ── */
export function ToastHost() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 w-[min(92vw,360px)]">
      {toasts.map((t) => (
        <div key={t.id} className={cx('anim-slide-left flex items-start gap-2.5 rounded-[13px] border px-4 py-3 shadow-2xl text-[12px] font-medium',
          t.kind === 'success' && 'bg-[#170f42] border-[#05e1f7]/35 text-white',
          t.kind === 'error' && 'bg-clay-600 border-clay-500 text-white',
          t.kind === 'info' && 'bg-card border-line text-ink')}>
          <span className={cx('mt-0.5 shrink-0', t.kind === 'success' ? 'text-[#05e1f7]' : t.kind === 'error' ? 'text-white' : 'text-pine-600')}>
            {t.kind === 'error' ? <IcAlert size={15} /> : <IcCheck size={15} />}
          </span>
          <span className="flex-1 leading-snug">{t.msg}</span>
          <button onClick={() => dismissToast(t.id)} className="opacity-65 hover:opacity-100 cursor-pointer shrink-0" aria-label="Dismiss">
            <IcX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── editorial metric tile ── */
export function Stat({ label, value, sub, tone = 'neutral', onClick }: {
  label: string; value: number; sub?: React.ReactNode;
  tone?: 'neutral' | 'pine' | 'brass' | 'clay' | 'steel';
  onClick?: () => void;
}) {
  const tones: Record<string, string> = {
    neutral: 'text-ink',
    pine: 'text-pine-600',
    brass: 'text-brass-600',
    clay: 'text-clay-600',
    steel: 'text-steel-600',
  };
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        'text-left rounded-[16px] p-5 border border-line bg-card transition-all duration-150 w-full',
        onClick && 'hover:border-pine-600 hover:-translate-y-0.5 cursor-pointer group',
      )}
    >
      <p className="cx-kicker group-hover:text-ink transition-colors">{label}</p>
      <p className={cx('font-editorial font-medium text-[38px] leading-none mt-3 tabular-nums tracking-[-0.04em]', tones[tone])}>
        <CountUp value={value} />
      </p>
      {sub && <p className="text-[11px] text-ink-faint mt-2 leading-tight">{sub}</p>}
    </button>
  );
}

/* ── skeleton loaders ── */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('skeleton rounded-lg', className)} />;
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Loading records" className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-line flex gap-3 bg-surface-elevated/50">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className={cx('h-3', i === 0 ? 'w-24' : 'flex-1')} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-4 py-3.5 border-b border-line-soft last:border-0 flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-xl shrink-0" />
          <Skeleton className={cx('h-3', r % 2 ? 'w-2/5' : 'w-1/2')} />
          <Skeleton className="h-3 flex-1 hidden sm:block" />
          <Skeleton className="h-3 w-20 hidden md:block" />
        </div>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function useSettling(key: string, ms = 260): boolean {
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    setSettling(true);
    const t = window.setTimeout(() => setSettling(false), ms);
    return () => window.clearTimeout(t);
  }, [key, ms]);
  return settling;
}

/** Tactile date token: weekday over serif day number. */
export function DayBox({ iso, tone = 'blue' }: { iso: string; tone?: 'blue' | 'navy' }) {
  const d = new Date(iso + 'T00:00:00');
  return (
    <div className={cx(
      'w-11 h-11 rounded-[12px] flex flex-col items-center justify-center shrink-0 border',
      tone === 'navy'
        ? 'bg-[#170f42] text-white border-[#170f42]'
        : 'bg-surface-elevated text-ink border-line',
    )} aria-hidden="true">
      <small className="text-[8px] font-mono uppercase font-medium tracking-[0.12em] opacity-75 leading-none">
        {d.toLocaleDateString('en-GB', { weekday: 'short' })}
      </small>
      <b className="font-editorial font-medium text-[16px] leading-none mt-1 tabular-nums">
        {String(d.getDate()).padStart(2, '0')}
      </b>
    </div>
  );
}
