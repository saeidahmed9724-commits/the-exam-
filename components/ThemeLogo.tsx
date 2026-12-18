import React from 'react';

interface ThemeLogoProps {
  variant?: 'full' | 'icon';
  className?: string;
  darkClassName?: string;
  lightClassName?: string;
  alt?: string;
  width?: number;
  height?: number;
}

const ThemeLogo: React.FC<ThemeLogoProps> = ({
  variant = 'icon',
  className = '',
  darkClassName,
  lightClassName,
  alt = 'EXAM COMMUNITY',
  width,
  height,
}) => {
  const darkSrc = variant === 'full' ? '/logo-dark.png' : '/logo-icon.png';
  const lightSrc = variant === 'full' ? '/logo-light.png' : '/logo-icon-light.png';

  return (
    <>
      <img
        src={darkSrc}
        alt={alt}
        width={width}
        height={height}
        className={`theme-logo-dark ${darkClassName ?? className}`}
      />
      <img
        src={lightSrc}
        alt={alt}
        width={width}
        height={height}
        className={`theme-logo-light ${lightClassName ?? className}`}
      />
    </>
  );
};

export default ThemeLogo;
