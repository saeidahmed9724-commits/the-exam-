import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  pulsePhase: number;
  pulseSpeed: number;
}

const DARK_PALETTE = ['#FF4B4B', '#D90D0D', '#F4F0F0', '#8A0A0A'];
const LIGHT_PALETTE = ['#FFFFFF', '#139A85', '#0D6E5F', '#7BE78B'];

interface AnimatedBackdropProps {
  paused?: boolean;
  theme?: 'dark' | 'light';
}

/**
 * iOS Safari gets no canvas at all: the particle canvas is the single most
 * expensive thing on the first screen there (a 30fps full-screen repaint under
 * the panels), and iOS kills the page when the graphics budget runs out.
 * The static gradient below looks the same behind the content.
 */
const isIosStatic = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('ios-mobile');

const AnimatedBackdrop: React.FC<AnimatedBackdropProps> = ({ paused = false, theme = 'dark' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // iOS Safari gets a still frame: a 30fps canvas under a stack of blur layers
    // is what got the page killed on iPhones (see index.css, html.ios-mobile).
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('ios-mobile');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let isMobileViewport = width < 640;

    const pointer = { x: -9999, y: -9999, active: false };
    const maxCount = isMobileViewport ? 16 : 38;
    const minCount = isMobileViewport ? 10 : 20;
    const count = Math.min(maxCount, Math.max(minCount, Math.floor((width * height) / 42000)));
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      size: Math.random() * 2 + 1,
      color: DARK_PALETTE[Math.floor(Math.random() * DARK_PALETTE.length)],
      alpha: Math.random() * 0.5 + 0.2,
      pulsePhase: Math.random() * Math.PI * 2,
      pulseSpeed: Math.random() * 0.025 + 0.01,
    }));
    const paletteIndices = particles.map((_, i) => i % DARK_PALETTE.length);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      isMobileViewport = width < 640;
    };
    const onMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        pointer.x = e.touches[0].clientX;
        pointer.y = e.touches[0].clientY;
        pointer.active = true;
      }
    };
    const onPointerEnd = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseleave', onPointerEnd);
    window.addEventListener('touchstart', onTouchMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onPointerEnd, { passive: true });

    let animId = 0;
    let lastFrameTime = 0;
    const CONNECT_DIST_SQ = 125 * 125;
    const POINTER_DIST_SQ = 150 * 150;

    const render = (now: number) => {
      if (document.hidden || pausedRef.current) {
        animId = requestAnimationFrame(render);
        return;
      }

      const frameIntervalMs = isMobileViewport ? 34 : 20; // ~30fps mobile, ~50fps desktop
      if (now - lastFrameTime < frameIntervalMs) {
        animId = requestAnimationFrame(render);
        return;
      }
      lastFrameTime = now;

      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === 'light';
      const activePalette = isLight ? LIGHT_PALETTE : DARK_PALETTE;

      if (pointer.active && !isMobileViewport) {
        const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 200);
        grad.addColorStop(0, isLight ? 'rgba(20, 155, 133, 0.16)' : 'rgba(255, 75, 75, 0.14)');
        grad.addColorStop(0.5, isLight ? 'rgba(255, 255, 255, 0.18)' : 'rgba(217, 13, 13, 0.05)');
        grad.addColorStop(1, isLight ? 'rgba(166, 240, 228, 0)' : 'rgba(13, 1, 2, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(pointer.x - 200, pointer.y - 200, 400, 400);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.color = activePalette[paletteIndices[i]];
        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          p.pulsePhase += p.pulseSpeed;

          if (pointer.active) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < POINTER_DIST_SQ && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = (150 - dist) / 150;
              p.x -= (dx / dist) * force * 0.8;
              p.y -= (dy / dist) * force * 0.8;
            }
          }

          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;
        }

        const glowAlpha = p.alpha * (0.65 + 0.35 * Math.sin(p.pulsePhase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = isLight ? glowAlpha * 0.72 : glowAlpha;
        if (!isMobileViewport) {
          ctx.shadowBlur = 8;
          ctx.shadowColor = isLight ? '#149B85' : '#FF4B4B';
        }
        ctx.fill();
        if (!isMobileViewport) {
          ctx.shadowBlur = 0;
        }

        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < CONNECT_DIST_SQ) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = isLight ? '#118271' : '#D90D0D';
            ctx.globalAlpha = (1 - Math.sqrt(distSq) / 125) * (isLight ? 0.13 : 0.16);
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && !prefersReducedMotion) {
        lastFrameTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onPointerEnd);
      window.removeEventListener('touchstart', onTouchMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onPointerEnd);
    };
  }, []);

  const isLight = theme === 'light';

  if (isIosStatic()) {
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-300"
        style={{
          background: isLight
            ? 'linear-gradient(155deg, #BDF8EE 0%, #A4EEE2 48%, #8CE3D5 100%)'
            : 'radial-gradient(120% 80% at 50% 0%, #2A0306 0%, #140304 45%, #0D0102 100%)',
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-300"
      style={{
        background: isLight
          ? 'linear-gradient(155deg, #BDF8EE 0%, #A4EEE2 48%, #8CE3D5 100%)'
          : '#0D0102',
      }}
      aria-hidden="true"
    >
      {/* Large soft radial corner glow */}
      <div
        className="absolute -top-44 -right-36 w-[520px] h-[520px] sm:w-[700px] sm:h-[700px] rounded-full blur-[120px]"
        style={{
          opacity: isLight ? 0.55 : 0.4,
          background: isLight
            ? 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(44, 212, 184, 0.28) 45%, transparent 72%)'
            : 'radial-gradient(circle, #D90D0D 0%, #6E0508 42%, transparent 72%)',
        }}
      />

      {/* Alternating soft radial glow bottom-left */}
      <div
        className="absolute -bottom-52 -left-40 w-[480px] h-[480px] sm:w-[680px] sm:h-[680px] rounded-full blur-[130px]"
        style={{
          opacity: isLight ? 0.45 : 0.3,
          background: isLight
            ? 'radial-gradient(circle, rgba(20, 155, 133, 0.35) 0%, rgba(139, 232, 130, 0.2) 50%, transparent 75%)'
            : 'radial-gradient(circle, #FF4B4B 0%, #2A0306 50%, transparent 75%)',
        }}
      />

      {/* Huge blurred edge rings */}
      <div
        className="absolute -top-36 -left-44 w-[380px] h-[380px] sm:w-[560px] sm:h-[560px] rounded-full blur-[18px] animate-float-slow"
        style={{
          border: isLight
            ? '36px solid rgba(255, 255, 255, 0.45)'
            : '36px solid rgba(217, 13, 13, 0.22)',
        }}
      />
      <div
        className="absolute top-[38%] -right-52 w-[400px] h-[400px] sm:w-[600px] sm:h-[600px] rounded-full blur-[22px] animate-float-reverse"
        style={{
          border: isLight
            ? '40px solid rgba(20, 155, 133, 0.14)'
            : '40px solid rgba(255, 75, 75, 0.16)',
        }}
      />
      <div
        className="hidden sm:block absolute -bottom-56 left-1/4 w-[500px] h-[500px] rounded-full blur-[20px]"
        style={{
          border: isLight
            ? '32px solid rgba(255, 255, 255, 0.35)'
            : '32px solid rgba(110, 5, 8, 0.45)',
        }}
      />

      {/* Thin looping line near the top */}
      <svg
        className={`absolute top-12 left-0 w-full h-44 ${isLight ? 'opacity-50' : 'opacity-45'}`}
        viewBox="0 0 1440 200"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="topLoopGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isLight ? '#159A85' : '#D90D0D'} stopOpacity="0" />
            <stop offset="30%" stopColor={isLight ? '#FFFFFF' : '#FF4B4B'} stopOpacity="0.9" />
            <stop offset="65%" stopColor={isLight ? '#149B85' : '#D90D0D'} stopOpacity="0.85" />
            <stop offset="100%" stopColor={isLight ? '#0D6E5F' : '#6E0508'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-40,120 C240,180 420,10 640,75 C820,128 740,175 660,130 C585,88 680,25 890,55 C1120,88 1240,150 1480,65"
          stroke="url(#topLoopGrad)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="1200"
          style={{ animation: 'loopDash 14s linear infinite' }}
        />
      </svg>

      {/* Subtle Red Constellation Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
};

export default AnimatedBackdrop;
