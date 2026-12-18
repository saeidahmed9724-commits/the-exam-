import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface ArcLauncherItem {
  id: string;
  label: string;
  sublabel: string;
  badge?: string | number | null;
  badgeTone?: 'brand' | 'success' | 'neutral';
  icon: React.ReactNode;
  onClick: () => void;
}

interface ArcViewportPreset {
  radius: number;
  stepDeg: number;
  maxVisibleSide: number;
  stageHeight: number;
  cardWidth: number;
  topOffset: number;
}

/**
 * Easy-to-tune arc geometry presets per viewport tier.
 * Inverted semi-circle arc: center sits `radius` px below the top apex.
 */
const ARC_PRESETS: Record<'mobile' | 'tablet' | 'desktop' | 'widescreen', ArcViewportPreset> = {
  mobile: {
    radius: 205,
    stepDeg: 26,
    maxVisibleSide: 1, // 3 visible cards: active + 1 per side
    stageHeight: 238,
    cardWidth: 140,
    topOffset: 18,
  },
  tablet: {
    radius: 420,
    stepDeg: 22,
    maxVisibleSide: 2, // 5 visible cards: active + 2 per side
    stageHeight: 332,
    cardWidth: 164,
    topOffset: 22,
  },
  desktop: {
    radius: 600,
    stepDeg: 20,
    maxVisibleSide: 2, // 5 visible cards across lg (~1024px) displays
    stageHeight: 382,
    cardWidth: 196,
    topOffset: 26,
  },
  widescreen: {
    radius: 780,
    stepDeg: 18,
    maxVisibleSide: 2, // 5 spacious cards spread across xl+ (1280px–1920px+) monitors
    stageHeight: 412,
    cardWidth: 228,
    topOffset: 28,
  },
};

function getViewportPreset(width: number): ArcViewportPreset {
  if (width < 640) return ARC_PRESETS.mobile;
  if (width < 960) return ARC_PRESETS.tablet;
  if (width < 1280) return ARC_PRESETS.desktop;
  return ARC_PRESETS.widescreen;
}

function getCyclicOffset(index: number, continuousCenter: number, total: number): number {
  if (total <= 0) return 0;
  let diff = ((index - continuousCenter) % total + total) % total;
  if (diff > total / 2) diff -= total;
  return diff;
}

interface ArcQuickLauncherProps {
  items: ArcLauncherItem[];
  dir?: 'rtl' | 'ltr';
  initialIndex?: number;
}

const ArcQuickLauncher: React.FC<ArcQuickLauncherProps> = ({
  items,
  dir = 'rtl',
  initialIndex = 0,
}) => {
  const count = items.length;
  // RTL direction multiplier: next (+1) fans leftward (-x, negative CSS rotation);
  // LTR flips so next (+1) fans rightward (+x, positive CSS rotation).
  const dirSign = dir === 'rtl' ? -1 : 1;

  const [preset, setPreset] = useState<ArcViewportPreset>(() =>
    typeof window !== 'undefined' ? getViewportPreset(window.innerWidth) : ARC_PRESETS.desktop
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  // Continuous integer index (can grow smoothly beyond [0, count - 1] so wrapping transitions never flip backward)
  const [targetStep, setTargetStep] = useState<number>(initialIndex);
  // Live drag offset in card-step units during pointer swipe
  const [dragStepDelta, setDragStepDelta] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeCardRef = useRef<HTMLButtonElement | null>(null);
  const shouldFocusActiveRef = useRef<boolean>(false);
  const wheelLockRef = useRef<number>(0);
  const dragMetaRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityPxPerMs: number;
    moved: boolean;
    axisLocked: 'none' | 'x' | 'y';
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerMs: 0,
    moved: false,
    axisLocked: 'none',
  });

  useEffect(() => {
    const onResize = () => setPreset(getViewportPreset(window.innerWidth));
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeIndex = useMemo(() => {
    if (count === 0) return 0;
    return ((Math.round(targetStep) % count) + count) % count;
  }, [targetStep, count]);

  useEffect(() => {
    if (shouldFocusActiveRef.current) {
      shouldFocusActiveRef.current = false;
      activeCardRef.current?.focus({ preventScroll: true });
    }
  }, [activeIndex]);

  const continuousPosition = targetStep + dragStepDelta;

  const pxPerStep = useMemo(() => {
    const rad = (preset.stepDeg * Math.PI) / 180;
    return Math.max(88, preset.radius * Math.sin(rad));
  }, [preset]);

  const stepBy = useCallback(
    (delta: number, moveFocus = false) => {
      if (count <= 1) return;
      if (moveFocus) shouldFocusActiveRef.current = true;
      setTargetStep((prev) => prev + delta);
    },
    [count]
  );

  const jumpToItem = useCallback(
    (desiredIdx: number, moveFocus = false) => {
      if (count === 0) return;
      const offset = getCyclicOffset(desiredIdx, targetStep, count);
      if (Math.abs(offset) < 0.001) return;
      if (moveFocus) shouldFocusActiveRef.current = true;
      setTargetStep((prev) => prev + Math.round(offset));
    },
    [count, targetStep]
  );

  // Pointer drag / touch swipe with axis lock & light release inertia
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const now = performance.now();
    dragMetaRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      velocityPxPerMs: 0,
      moved: false,
      axisLocked: 'none',
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta.active || meta.pointerId !== e.pointerId) return;

    const dx = e.clientX - meta.startX;
    const dy = e.clientY - meta.startY;

    if (meta.axisLocked === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        // Yield cleanly to vertical page scrolling
        meta.axisLocked = 'y';
        meta.active = false;
        return;
      }
      meta.axisLocked = 'x';
      meta.moved = true;
      setIsDragging(true);
      try {
        stageRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* ignore synthetic pointer capture refusal */
      }
    }

    if (meta.axisLocked === 'x') {
      const now = performance.now();
      const dt = Math.max(8, now - meta.lastTime);
      const instantVel = (e.clientX - meta.lastX) / dt;
      meta.velocityPxPerMs = meta.velocityPxPerMs * 0.65 + instantVel * 0.35;
      meta.lastX = e.clientX;
      meta.lastTime = now;

      // In RTL (dirSign = -1): dragging right (dx > 0) pulls left cards or moves prev?
      // Physical grab rule: moving finger RIGHT (+dx) shifts cards RIGHT (+x), so items on the left (-x) move toward center?
      // Wait: x = dirSign * R * sin(i - pos). Increasing pos shifts existing card's offset (i - pos) MORE NEGATIVE.
      // For RTL (dirSign = -1), MORE NEGATIVE offset => POSITIVE x (shifts cards RIGHT!).
      // Therefore: +dx displacement corresponds to -(dirSign) * dx / pxPerStep!
      // Verify: RTL (dirSign=-1): drag RIGHT (+dx) -> deltaPos = +dx / pxPerStep -> moves rightward (-1 -> 0 -> +1 steps into center from left? No, wait):
      // Wait! In RTL, card +1 is on the LEFT (x < 0). If you swipe your finger RIGHT (+dx), card +1 shifts RIGHT toward center (x moves from -113px to 0)!
      // Moving card +1 to center means continuousPosition increases toward +1!
      // Check formula: offset(1) = 1 - pos. When pos = +1, offset(1) = 0 (CENTER)!
      // So drag RIGHT (+dx) -> deltaStep = -dirSign * (dx / pxPerStep) -> +dx/pxPerStep in RTL -> moves card on the LEFT (+1) rightward into center! 100% physically locked to the finger!
      const rawStepDelta = (-dirSign * dx) / pxPerStep;
      setDragStepDelta(rawStepDelta);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta.active || meta.pointerId !== e.pointerId) return;

    if (meta.axisLocked === 'x') {
      const dx = e.clientX - meta.startX;
      // Add subtle inertia projection (~130ms of velocity) before snapping to nearest integer card
      const projectedDx = dx + meta.velocityPxPerMs * 130;
      const projectedStepDelta = (-dirSign * projectedDx) / pxPerStep;
      const snappedDelta = Math.round(projectedStepDelta);

      setTargetStep((prev) => prev + snappedDelta);
      setDragStepDelta(0);
      setIsDragging(false);

      try {
        if (stageRef.current?.hasPointerCapture(e.pointerId)) {
          stageRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }

      // Suppress accidental button click right after swipe
      window.setTimeout(() => {
        dragMetaRef.current.moved = false;
      }, 40);
    } else {
      setDragStepDelta(0);
      setIsDragging(false);
    }

    meta.active = false;
    meta.pointerId = null;
    meta.axisLocked = 'none';
  };

  // Horizontal wheel / trackpad gesture support
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    const delta = absX > absY ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (Math.abs(delta) < 12) return;

    e.preventDefault();
    const now = performance.now();
    if (now - wheelLockRef.current < 260) return;
    wheelLockRef.current = now;

    // Trackpad swipe left (deltaX > 0) advances rightward/next in RTL?
    // On trackpad, scrolling right (`deltaX > 0`) reveals content on the right -> moves LTR forward;
    // in RTL, scrolling left (`deltaX < 0`) moves forward to the left card (+1), `deltaX > 0` moves to right card (-1).
    const stepDir = dir === 'rtl' ? (delta < 0 ? 1 : -1) : delta > 0 ? 1 : -1;
    stepBy(stepDir);
  };

  // RTL Keyboard navigation on the carousel region
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(dir === 'rtl' ? 1 : -1, true);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(dir === 'rtl' ? -1 : 1, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      jumpToItem(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      jumpToItem(count - 1, true);
    }
  };

  const navPrevStep = dir === 'rtl' ? -1 : 1; // In RTL, right arrow (→) goes to previous/right card
  const navNextStep = dir === 'rtl' ? 1 : -1; // In RTL, left arrow (←) goes to next/left card

  const stageStyle = {
    height: `${preset.stageHeight}px`,
    '--arc-radius': `${preset.radius}px`,
    '--arc-step-deg': `${preset.stepDeg}deg`,
    '--arc-max-visible': `${preset.maxVisibleSide * 2 + 1}`,
  } as React.CSSProperties;

  return (
    <section
      className="w-full min-w-0 space-y-2.5 pt-1"
      role="region"
      aria-roledescription="carousel"
      aria-label="اختر وجهتك"
      dir={dir}
      onKeyDown={handleKeyDown}
    >
      {/* Header Controls Row */}
      <div className="flex items-center justify-between px-1 sm:px-2 lg:px-4">
        <div className="flex items-center gap-2 lg:gap-3 text-right">
          <span className="text-xs sm:text-sm lg:text-lg font-black text-white tracking-tight">
            اختر وجهتك
          </span>
          <span className="text-[11px] lg:text-sm font-bold text-[#D9C2C2]">
            · {items[activeIndex]?.label || ''} ({activeIndex + 1}/{count})
          </span>
        </div>

        <div className="flex items-center gap-2 lg:gap-2.5">
          <button
            type="button"
            onClick={() => stepBy(navPrevStep)}
            aria-label={dir === 'rtl' ? 'الكارت السابق (يمين)' : 'Previous card'}
            className="touch-press w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-[#170406] hover:bg-[#2A0509] border border-white/15 hover:border-white/30 text-[#F4E6E6] hover:text-white flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => stepBy(navNextStep)}
            aria-label={dir === 'rtl' ? 'الكارت التالي (يسار)' : 'Next card'}
            className="touch-press w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-[#170406] hover:bg-[#2A0509] border border-white/15 hover:border-white/30 text-[#F4E6E6] hover:text-white flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Inverted Semi-Circle Arc Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        onWheel={handleWheel}
        style={stageStyle}
        className="relative w-full overflow-x-clip overflow-y-visible select-none touch-pan-y cursor-grab active:cursor-grabbing"
      >
        {/* Subtle Horizon Arc Guide Line Behind Cards */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 180"
          preserveAspectRatio="none"
          className="arc-guide-svg pointer-events-none absolute inset-x-0 top-10 lg:top-12 w-full h-36 lg:h-48 opacity-25 text-[#FF4B4B]"
        >
          <path
            d="M 20 170 Q 500 -10 980 170"
            fill="none"
            stroke="url(#arcGuideGrad)"
            strokeWidth="1.5"
            strokeDasharray="5 7"
          />
          <defs>
            <linearGradient id="arcGuideGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
              <stop offset="50%" stopColor="currentColor" stopOpacity="0.85" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>

        {items.map((item, idx) => {
          const offset = getCyclicOffset(idx, continuousPosition, count);
          const absOffset = Math.abs(offset);

          // Strict arc visibility bounds: hide cards beyond maxVisibleSide smoothly
          const isWithinHardCull = absOffset <= 3;
          const isVisuallyDisplayed = absOffset <= preset.maxVisibleSide + 0.45;
          const isActive = idx === activeIndex && !isDragging;
          const isNearCenter = absOffset < 0.45;

          const thetaDeg = offset * preset.stepDeg;
          const thetaRad = (thetaDeg * Math.PI) / 180;

          // Circular arc coordinates (center sits below apex at +R):
          // x = dirSign * R * sin(θ), y = R * (1 - cos(θ)), rotate = dirSign * θ
          const x = dirSign * preset.radius * Math.sin(thetaRad);
          const y = preset.radius * (1 - Math.cos(thetaRad));
          const rotateDeg = dirSign * thetaDeg;

          // Scale & opacity hierarchy
          const scale =
            absOffset < 1
              ? 1.08 - absOffset * (1.08 - 0.92)
              : Math.max(0.76, 0.92 - (absOffset - 1) * 0.1);

          let opacity = 1;
          if (!isWithinHardCull || !isVisuallyDisplayed) {
            opacity = 0;
          } else if (absOffset > 0.15) {
            opacity = Math.max(0.55, Math.min(0.85, 0.85 - ((absOffset - 1) * 0.25)));
            if (absOffset < 1) {
              opacity = 1 - absOffset * 0.15;
            }
          }

          const zIndex = 40 - Math.round(absOffset * 10);
          const cardVisualActive = isNearCenter;

          const transitionStyle =
            isDragging || prefersReducedMotion
              ? 'none'
              : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease';

          return (
            <button
              key={item.id}
              ref={isActive ? activeCardRef : undefined}
              type="button"
              tabIndex={isActive ? 0 : -1}
              aria-current={isActive ? 'true' : undefined}
              aria-hidden={!isWithinHardCull || !isVisuallyDisplayed ? 'true' : undefined}
              aria-label={`${item.label} — ${item.sublabel}`}
              onClick={() => {
                if (dragMetaRef.current.moved) {
                  dragMetaRef.current.moved = false;
                  return;
                }
                if (idx === activeIndex) {
                  item.onClick();
                } else {
                  jumpToItem(idx);
                }
              }}
              style={{
                width: `${preset.cardWidth}px`,
                left: '50%',
                top: `${preset.topOffset}px`,
                marginLeft: `${-preset.cardWidth / 2}px`,
                transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rotateDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
                opacity,
                zIndex,
                transition: transitionStyle,
                willChange: 'transform, opacity',
                pointerEvents: isWithinHardCull && isVisuallyDisplayed ? 'auto' : 'none',
              }}
              className={`group touch-press absolute min-h-[126px] sm:min-h-[140px] lg:min-h-[164px] xl:min-h-[180px] rounded-[20px] lg:rounded-[24px] p-4 lg:p-5 xl:p-6 flex flex-col justify-between gap-4 lg:gap-5 text-right border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                cardVisualActive
                  ? 'arc-card-active bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_16px_38px_rgba(217,13,13,0.42)] hover:bg-white'
                  : 'arc-card-idle bg-[#170406]/95 text-white border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_26px_rgba(0,0,0,0.48)] hover:bg-[#220508] hover:border-[#FF4B4B]/45'
              }`}
            >
              {/* Top row: Unified crisp SVG icon + restrained badge (preserved card design) */}
              <div className="flex items-start justify-between gap-2 w-full">
                <span
                  className={`arc-card-icon w-11 h-11 lg:w-12 lg:h-12 xl:w-14 xl:h-14 rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
                    cardVisualActive
                      ? 'bg-[#8A0A0A] text-white shadow-[0_6px_16px_rgba(138,10,10,0.3)]'
                      : 'bg-[#260609] text-[#FF4B4B] border border-[#FF4B4B]/25 group-hover:bg-[#D90D0D] group-hover:text-white group-hover:border-transparent'
                  }`}
                >
                  {item.icon}
                </span>

                {item.badge !== undefined && item.badge !== null && (
                  <span
                    className={`arc-card-badge px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-full text-[10px] lg:text-xs font-black leading-tight tabular-nums ${
                      cardVisualActive
                        ? 'bg-[#8A0A0A]/12 text-[#8A0A0A]'
                        : 'bg-white/[0.08] text-[#F4E6E6] border border-white/[0.1]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>

              {/* Bottom row: Clear typographic hierarchy (preserved card design, full contrast) */}
              <div className="space-y-0.5 lg:space-y-1 w-full">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`arc-card-title text-sm sm:text-[15px] lg:text-base xl:text-lg font-black truncate ${
                      cardVisualActive ? 'text-[#8A0A0A]' : 'text-white'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`arc-card-arrow text-xs lg:text-sm font-black transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none ${
                      cardVisualActive ? 'text-[#8A0A0A]/80' : 'text-[#D9C2C2] group-hover:text-white'
                    }`}
                  >
                    ←
                  </span>
                </div>
                <p
                  className={`arc-card-sublabel text-[11px] lg:text-xs xl:text-[13px] font-bold truncate ${
                    cardVisualActive ? 'text-[#6E0508]' : 'text-[#D9C2C2]'
                  }`}
                >
                  {item.sublabel}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Arc Pagination Dots */}
      <div className="flex items-center justify-center gap-1 pt-1" role="tablist" aria-label="بطاقات التنقل">
        {items.map((item, dotIdx) => {
          const isCurrent = dotIdx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={item.label}
              onClick={() => jumpToItem(dotIdx)}
              className="p-2 cursor-pointer flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  isCurrent ? 'arc-dot-active w-7 bg-[#FF4B4B]' : 'arc-dot-idle w-2 bg-white/25 hover:bg-white/45'
                }`}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default ArcQuickLauncher;
