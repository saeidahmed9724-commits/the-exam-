import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../utils/motion';

/* ==========================================================================
   4. SKELETON HANDOFF (Question Bank & Results)
   ========================================================================== */
export const SkeletonHandoff: React.FC<{
  variant: 'bank' | 'results';
  rows?: number;
}> = ({ variant, rows = 4 }) => {
  if (variant === 'results') {
    return (
      <div className="w-full max-w-2xl mx-auto red-glass-panel rounded-2xl p-6 sm:p-8 space-y-5 animate-fade-in" aria-busy="true" aria-label="جاري تجهيز النتيجة">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="h-6 w-40 rounded-xl shimmer-skeleton" />
            <div className="h-3.5 w-56 rounded-lg shimmer-skeleton" />
          </div>
          <div className="w-20 h-20 rounded-2xl shimmer-skeleton shrink-0" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-2xl shimmer-skeleton" />
          ))}
        </div>
        <div className="h-12 w-full rounded-2xl shimmer-skeleton" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-3.5 py-2 animate-fade-in" aria-busy="true" aria-label="جاري تحميل بنك الأسئلة">
      <div className="red-glass-panel rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="h-10 w-28 rounded-xl shimmer-skeleton" />
        <div className="h-7 w-48 rounded-xl shimmer-skeleton" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="red-glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
          style={{ animationDelay: `${i * 45}ms` }}
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl shimmer-skeleton shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-4/5 rounded-lg shimmer-skeleton" />
              <div className="h-4 w-3/5 rounded-lg shimmer-skeleton" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-11 rounded-2xl shimmer-skeleton" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

/* ==========================================================================
   12. ACCORDION REVEAL (Smooth grid-row height + 60ms inner text fade)
   ========================================================================== */
export const AccordionReveal: React.FC<{
  open: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ open, className = '', children }) => (
  <div className={`accordion-reveal ${className}`} data-open={open ? 'true' : 'false'}>
    <div className="accordion-reveal-inner">{children}</div>
  </div>
);

/* ==========================================================================
   13. COPY-TO-CHECK MORPH (Flips into checkmark for 1.2s then reverts)
   ========================================================================== */
export const CopyCheckButton: React.FC<{
  text: string;
  label: string;
  copiedLabel?: string;
  className?: string;
  onCopied?: () => void;
}> = ({ text, label, copiedLabel = 'تم النسخ', className = '', onCopied }) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    onCopied?.();
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${className} transition-all duration-200 ${
        copied ? 'ring-1 ring-emerald-400/60 bg-emerald-950/75 text-emerald-200' : ''
      }`}
    >
      <span
        key={copied ? 'check' : 'copy'}
        className="inline-flex items-center gap-1.5 animate-copy-flip"
      >
        {copied ? (
          <>
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{copiedLabel}</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </span>
    </button>
  );
};

/* ==========================================================================
   5. BUTTON TO PROGRESS (Morphs into progress bar during async action)
   ========================================================================== */
export const ProgressMorphButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    loading: boolean;
    loadingLabel?: string;
  }
>(({ loading, loadingLabel = 'جاري التنفيذ...', children, className = '', disabled, ...rest }, ref) => {
  return (
    <button
      ref={ref}
      {...rest}
      disabled={disabled || loading}
      className={`relative overflow-hidden transition-all duration-200 ${
        loading ? 'btn-progress-morph !rounded-full' : ''
      } ${className}`}
    >
      {loading ? (
        <span className="relative z-10 flex items-center justify-center gap-2 w-full">
          <span className="text-xs font-black">{loadingLabel}</span>
          <span className="absolute inset-x-0 bottom-0 h-1 bg-black/25 overflow-hidden rounded-full">
            <span className="block h-full w-1/2 bg-white/90 rounded-full animate-progress-indeterminate" />
          </span>
        </span>
      ) : (
        children
      )}
    </button>
  );
});
ProgressMorphButton.displayName = 'ProgressMorphButton';

/* ==========================================================================
   11. TOAST SWIPE & STACK (Depth stack + velocity swipe-to-dismiss)
   ========================================================================== */
export interface StackedToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'danger';
}

export const ToastStack: React.FC<{
  items: StackedToastItem[];
  onDismiss: (id: string) => void;
}> = ({ items, onDismiss }) => {
  const [dragX, setDragX] = useState<Record<string, number>>({});
  const startRef = useRef<{ id: string; x: number; t: number } | null>(null);

  if (items.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-88 z-[175] pointer-events-none flex flex-col-reverse gap-2"
      aria-live="polite"
    >
      {items.slice(-3).map((item, idx, arr) => {
        const depth = arr.length - 1 - idx;
        const dx = dragX[item.id] ?? 0;
        const scale = Math.max(0.9, 1 - depth * 0.04);
        const yOffset = depth * -6;
        const opacity = Math.max(0.7, 1 - depth * 0.14);

        return (
          <div
            key={item.id}
            role="status"
            onPointerDown={(e) => {
              startRef.current = { id: item.id, x: e.clientX, t: Date.now() };
            }}
            onPointerMove={(e) => {
              if (!startRef.current || startRef.current.id !== item.id) return;
              const delta = e.clientX - startRef.current.x;
              setDragX((prev) => ({ ...prev, [item.id]: delta }));
            }}
            onPointerUp={(e) => {
              if (!startRef.current || startRef.current.id !== item.id) return;
              const delta = e.clientX - startRef.current.x;
              const dt = Math.max(1, Date.now() - startRef.current.t);
              const velocity = Math.abs(delta) / dt;
              startRef.current = null;
              if (Math.abs(delta) > 72 || velocity > 0.45) {
                onDismiss(item.id);
              } else {
                setDragX((prev) => ({ ...prev, [item.id]: 0 }));
              }
            }}
            onPointerCancel={() => {
              startRef.current = null;
              setDragX((prev) => ({ ...prev, [item.id]: 0 }));
            }}
            style={{
              transform: `translate3d(${dx}px, ${yOffset}px, 0) scale(${scale})`,
              opacity: dx ? Math.max(0.25, opacity - Math.abs(dx) / 220) : opacity,
              transition: dx ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
              touchAction: 'pan-y',
            }}
            className="pointer-events-auto cursor-grab active:cursor-grabbing red-glass-panel holo-border rounded-2xl px-4 py-3 text-xs sm:text-sm font-black text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] flex items-center justify-between gap-2 select-none"
          >
            <span className="flex-1">{item.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="إغلاق التنبيه"
              className="text-[#E8D6D6]/70 hover:text-white text-xs px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
};

/* ==========================================================================
   15. UNDO COUNTDOWN RING (Radial countdown ring + restore item)
   ========================================================================== */
export const UndoCountdownSnackbar: React.FC<{
  label: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}> = ({ label, durationMs = 5000, onUndo, onDismiss }) => {
  const [msLeft, setMsLeft] = useState(durationMs);

  useEffect(() => {
    setMsLeft(durationMs);
    if (prefersReducedMotion()) {
      const t = window.setTimeout(onDismiss, durationMs);
      return () => window.clearTimeout(t);
    }
    const start = Date.now();
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const left = Math.max(0, durationMs - elapsed);
      setMsLeft(left);
      if (left <= 0) {
        window.clearInterval(interval);
        onDismiss();
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [label, durationMs, onDismiss]);

  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, msLeft / durationMs));
  const dashOffset = circumference * (1 - ratio);
  const secsLeft = Math.ceil(msLeft / 1000);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[180] w-[calc(100%-2rem)] max-w-md animate-sheet-up"
    >
      <div className="red-glass-panel holo-border rounded-2xl px-4 py-3 shadow-[0_14px_38px_rgba(217,13,13,0.45)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-7 h-7 shrink-0 flex items-center justify-center">
            <svg className="w-7 h-7 -rotate-90" viewBox="0 0 28 28" aria-hidden="true">
              <circle
                cx="14"
                cy="14"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2.5"
              />
              <circle
                cx="14"
                cy="14"
                r={radius}
                fill="none"
                stroke="#FF4B4B"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute text-[9px] font-black text-white tabular-nums">
              {secsLeft}
            </span>
          </div>
          <span className="text-xs sm:text-sm font-black text-white truncate">{label}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            className="touch-press px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs font-black cursor-pointer"
          >
            تراجع ↶
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-[#E8D6D6]/70 hover:text-white text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
};
