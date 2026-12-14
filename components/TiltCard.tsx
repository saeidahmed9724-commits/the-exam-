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
  glowColor = 'rgba(0, 200, 255, 0.22)',
  as = 'button',
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const [transform, setTransform] = useState('perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50, opacity: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (disabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = (x / rect.width) * 100;
    const py = (y / rect.height) * 100;

    const rotateY = ((x / rect.width) - 0.5) * (maxTilt * 2);
    const rotateX = -((y / rect.height) - 0.5) * (maxTilt * 2);

    setTransform(`perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.02, 1.02, 1.02)`);
    setSpotlight({ x: px, y: py, opacity: 1 });
  };

  const handleMouseLeave = () => {
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
    setSpotlight((prev) => ({ ...prev, opacity: 0 }));
  };

  const sharedProps = {
    ref: cardRef as any,
    onClick: disabled ? undefined : onClick,
    onMouseMove: handleMouseMove,
    onMouseLeave: handleMouseLeave,
    style: {
      transform: disabled ? undefined : transform,
      transition: spotlight.opacity ? 'transform 120ms ease-out' : 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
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
            background: `radial-gradient(280px circle at ${spotlight.x}% ${spotlight.y}%, ${glowColor}, transparent 75%)`,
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
