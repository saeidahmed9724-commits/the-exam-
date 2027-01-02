import React, { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  active: boolean;
  intensity?: 'normal' | 'high';
  /** Opacity lost per frame; higher ends the burst sooner. */
  fade?: number;
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
  shape: 'rect' | 'circle' | 'spark';
}

const COLORS = ['#FF4B4B', '#D90D0D', '#F4F0F0', '#FFFFFF', '#8A0A0A'];

const ConfettiBurst: React.FC<ConfettiBurstProps> = ({ active, intensity = 'normal', fade = 0.0075 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const count = intensity === 'high' ? 140 : 80;
    const pieces: Piece[] = [];

    const spawnBurst = (originX: number, originY: number, amount: number) => {
      for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 11 + 4;
        const shapes: Piece['shape'][] = ['rect', 'circle', 'spark'];
        pieces.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 5,
          size: Math.random() * 7 + 4,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * 360,
          vRot: (Math.random() - 0.5) * 14,
          alpha: 1,
          shape: shapes[Math.floor(Math.random() * shapes.length)],
        });
      }
    };

    // Dual-side cannon burst + center burst
    spawnBurst(width * 0.25, height * 0.45, Math.floor(count * 0.35));
    spawnBurst(width * 0.75, height * 0.45, Math.floor(count * 0.35));
    const timer = setTimeout(() => {
      spawnBurst(width * 0.5, height * 0.3, Math.floor(count * 0.4));
    }, 350);

    let animId = 0;

    const animate = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of pieces) {
        if (p.alpha <= 0.02) continue;
        alive++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24; // gravity
        p.vx *= 0.985; // drag
        p.rotation += p.vRot;
        p.alpha -= fade;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'spark') {
          ctx.fillRect(-p.size, -1.5, p.size * 2, 3);
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      if (alive > 0) {
        animId = requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    animId = requestAnimationFrame(animate);

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [active, intensity, fade]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[130] w-full h-full"
      aria-hidden="true"
    />
  );
};

export default ConfettiBurst;
