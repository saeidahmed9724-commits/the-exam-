import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export function initMotion(): void {
  if (typeof document === 'undefined') return;
  if (prefersReducedMotion()) {
    document.documentElement.classList.add('reduced-motion');
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * 2. Magnetic Button (Desktop pointer:fine + hover:hover only)
 * Gently pulls primary CTAs up to maxPx (default 4px) toward the cursor.
 */
export function useMagneticButton<T extends HTMLElement = HTMLButtonElement>(maxPx = 4) {
  const ref = useRef<T | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDesktopFine = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    isDesktopFine.current =
      window.matchMedia('(hover: hover) and (pointer: fine)').matches && !prefersReducedMotion();
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (!isDesktopFine.current || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const relX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const relY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setOffset({
        x: Math.max(-maxPx, Math.min(maxPx, relX * maxPx)),
        y: Math.max(-maxPx, Math.min(maxPx, relY * maxPx)),
      });
    },
    [maxPx]
  );

  const onPointerLeave = useCallback(() => {
    setOffset({ x: 0, y: 0 });
  }, []);

  const style: React.CSSProperties =
    offset.x === 0 && offset.y === 0
      ? { transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)' }
      : {
          transform: `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
          transition: 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1)',
        };

  return { ref, style, onPointerMove, onPointerLeave };
}

/**
 * 8. Shared-Element Morph using native View Transitions API with graceful fallback.
 */
export function startSharedViewTransition(update: () => void): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(update);
      return;
    } catch {
      // Fallback below
    }
  }
  update();
}

/**
 * 14. Parallax Header Collapse — scales, blurs, and moves slower than the body while scrolling.
 */
export function useParallaxCollapse(maxScroll = 220) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) return;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = Math.max(0, window.scrollY || 0);
        const next = Math.min(1, y / maxScroll);
        setProgress((prev) => (Math.abs(prev - next) > 0.008 ? next : prev));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [maxScroll]);

  const style: React.CSSProperties =
    progress <= 0
      ? {}
      : {
          transform: `translate3d(0, ${(progress * 26).toFixed(1)}px, 0) scale(${(
            1 -
            progress * 0.045
          ).toFixed(4)})`,
          filter: progress > 0.05 ? `blur(${(progress * 3.5).toFixed(2)}px)` : undefined,
          opacity: Number((1 - progress * 0.22).toFixed(3)),
          willChange: 'transform, filter, opacity',
        };

  return { progress, style };
}
