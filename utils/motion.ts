/**
 * Lightweight global motion layer.
 * - Cursor spotlight that follows the pointer inside glass cards (desktop only)
 * - Press ripple on primary buttons
 * Both are driven by event delegation, so no component needs to change,
 * and both are skipped when the user prefers reduced motion.
 */

const SPOT_SELECTOR = '.glass-card, .light-feature-tile';
const RIPPLE_SELECTOR = '.main-cta-btn, .neon-glow-btn-primary';

export function initMotion(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;

  if (canHover) {
    let frame = 0;
    let lastEvent: PointerEvent | null = null;

    const update = () => {
      frame = 0;
      const e = lastEvent;
      if (!e) return;
      const target = (e.target as Element | null)?.closest?.(SPOT_SELECTOR) as HTMLElement | null;
      if (!target) return;

      let spot = target.querySelector<HTMLElement>(':scope > .fx-spot');
      if (!spot) {
        if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
        spot = document.createElement('span');
        spot.className = 'fx-spot';
        spot.setAttribute('aria-hidden', 'true');
        target.appendChild(spot);
      }
      const rect = target.getBoundingClientRect();
      spot.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      spot.style.setProperty('--my', `${e.clientY - rect.top}px`);
    };

    document.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        lastEvent = e;
        if (!frame) frame = requestAnimationFrame(update);
      },
      { passive: true }
    );
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      const btn = (e.target as Element | null)?.closest?.(RIPPLE_SELECTOR) as HTMLElement | null;
      if (!btn || (btn as HTMLButtonElement).disabled) return;

      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      const ripple = document.createElement('span');
      ripple.className = 'fx-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      btn.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
      window.setTimeout(() => ripple.remove(), 900);
    },
    { passive: true }
  );
}
