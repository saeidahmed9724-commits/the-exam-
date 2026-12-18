import React, { useRef, useState } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  style?: React.CSSProperties;
  maxTilt?: number;
  glowColor?: string;
  as?: 'button' | 'div';
}

const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  onClick,
  disabled = false,
  style,
  maxTilt = 8,
  glowColor = 'var(--tilt-glow, rgba(255, 75, 75, 0.24))',
  as = 'button',
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const [transform, setTransform] = useState('perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50, opacity: 0 });

  const updateFromCoords = (clientX: number, clientY: number, scale = 1.02) => {
    if (disabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const px = (x / rect.width) * 100;
    const py = (y / rect.height) * 100;

    const rotateY = ((x / rect.width) - 0.5) * (maxTilt * 2);
    const rotateX = -((y / rect.height) - 0.5) * (maxTilt * 2);

    setTransform(`perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(${scale}, ${scale}, ${scale})`);
    setSpotlight({ x: px, y: py, opacity: 1 });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    updateFromCoords(e.clientX, e.clientY, 1.02);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length > 0) {
      updateFromCoords(e.touches[0].clientX, e.touches[0].clientY, 0.975);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length > 0) {
      updateFromCoords(e.touches[0].clientX, e.touches[0].clientY, 0.985);
    }
  };

  const handleReset = () => {
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
    setSpotlight((prev) => ({ ...prev, opacity: 0 }));
  };

  const sharedProps = {
    ref: cardRef as any,
    onClick: disabled ? undefined : onClick,
    onMouseMove: handleMouseMove,
    onMouseLeave: handleReset,
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleReset,
    onTouchCancel: handleReset,
    style: {
      transform: disabled ? undefined : transform,
      transition: spotlight.opacity ? 'transform 120ms ease-out' : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
      transformStyle: 'preserve-3d' as const,
      ...style,
    },
    className: `relative ${className}`,
  };

  const content = (
    <>
      {!disabled && (
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 z-[1]"
          style={{
            opacity: spotlight.opacity,
            background: `radial-gradient(260px circle at ${spotlight.x}% ${spotlight.y}%, ${glowColor}, transparent 75%)`,
          }}
        />
      )}
      {children}
    </>
  );

  if (as === 'div') {
    return <div {...sharedProps}>{content}</div>;
  }

  return (
    <button type="button" disabled={disabled} {...sharedProps}>
      {content}
    </button>
  );
};

export default TiltCard;
