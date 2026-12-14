import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  pulseSpeed: number;
  pulsePhase: number;
}

const PALETTE = ['#00C8FF', '#1E6DFF', '#63D6FF', '#2EA8FF'];

const AnimatedBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: -9999, y: -9999, active: false };
    const particleCount = Math.min(68, Math.max(32, Math.floor((width * height) / 26000)));
    const particles: Particle[] = [];

    const createParticle = (): Particle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.55,
      radius: Math.random() * 2.1 + 1.1,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      alpha: Math.random() * 0.55 + 0.3,
      pulseSpeed: Math.random() * 0.03 + 0.01,
      pulsePhase: Math.random() * Math.PI * 2,
    });

    for (let i = 0; i < particleCount; i++) {
      particles.push(createParticle());
    }

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
      }
    };

    const handleTouchEnd = () => {
      mouse.active = false;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('touchstart', handleTouchMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    let animId = 0;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Soft cursor radial illumination
      if (mouse.active) {
        const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 220);
        grad.addColorStop(0, 'rgba(0, 200, 255, 0.14)');
        grad.addColorStop(0.5, 'rgba(30, 109, 255, 0.05)');
        grad.addColorStop(1, 'rgba(3, 8, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(mouse.x - 220, mouse.y - 220, 440, 440);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          p.pulsePhase += p.pulseSpeed;

          // Interactive cursor magnetic attraction/repulsion gentle swirl
          if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 170 && dist > 1) {
              const force = (170 - dist) / 170;
              p.x -= (dx / dist) * force * 0.9;
              p.y -= (dy / dist) * force * 0.9;
            }
          }

          // Wrap edges smoothly
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;
        }

        const glowAlpha = p.alpha * (0.7 + 0.3 * Math.sin(p.pulsePhase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = glowAlpha;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Draw constellation connections
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = '#2EA8FF';
            ctx.globalAlpha = (1 - dist / 135) * 0.22;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }

        // Connect to cursor
        if (mouse.active) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 185) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = '#00C8FF';
            ctx.globalAlpha = (1 - dist / 185) * 0.42;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('touchstart', handleTouchMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      {/* Ambient Aurora Orbs */}
      <div
        className="absolute -top-36 -right-24 w-[480px] h-[480px] rounded-full blur-[120px] opacity-35"
        style={{
          background: 'radial-gradient(circle, #1E6DFF 0%, transparent 70%)',
          animation: 'auroraDrift 14s ease-in-out infinite',
        }}
      />
      <div
        className="absolute top-1/3 -left-32 w-[420px] h-[420px] rounded-full blur-[120px] opacity-25"
        style={{
          background: 'radial-gradient(circle, #00C8FF 0%, transparent 70%)',
          animation: 'auroraDrift 18s ease-in-out infinite reverse',
        }}
      />
      <div
        className="absolute -bottom-40 left-1/2 -translate-x-1/2 w-[680px] h-[360px] rounded-full blur-[130px] opacity-30"
        style={{
          background: 'radial-gradient(circle, #2EA8FF 0%, transparent 70%)',
          animation: 'auroraDrift 16s ease-in-out infinite',
        }}
      />

      {/* Subtle Moving Cyber Grid Horizon */}
      <div
        className="absolute inset-0 cyber-grid-bg opacity-45"
        style={{
          maskImage: 'radial-gradient(ellipse at 50% 45%, black 25%, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 45%, black 25%, transparent 80%)',
        }}
      />

      {/* Interactive Particle Constellation Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
};

export default AnimatedBackdrop;
