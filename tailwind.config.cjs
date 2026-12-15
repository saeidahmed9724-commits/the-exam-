/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './App.tsx',
    './index.tsx',
    './components/**/*.{ts,tsx}',
    './services/**/*.{ts,tsx}',
    './utils/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Inter', 'sans-serif'],
        display: ['Inter', 'Cairo', 'sans-serif'],
      },
      colors: {
        bgRoot: '#0D0102',
        deepRed: '#2A0306',
        crimsonSurface: '#6E0508',
        primary: '#D90D0D',
        glowRed: '#FF4B4B',
        textPrimary: '#FFFFFF',
        textSecondary: '#E8D6D6',
        lightTile: '#F4F0F0',
        darkRedInk: '#8A0A0A',
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-6px)' },
          '75%': { transform: 'translateX(6px)' },
        },
        pulseScale: {
          '0%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.03)' },
          '100%': { transform: 'scale(1)' },
        },
        enterScale: {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(8px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        exitScale: {
          '0%': { opacity: '1', transform: 'scale(1)' },
          '100%': { opacity: '0', transform: 'scale(0.97)' },
        },
      },
      animation: {
        shake: 'shake 0.3s ease-in-out',
        'pulse-scale': 'pulseScale 0.3s ease-out',
        'enter-card': 'enterScale 0.25s ease-out forwards',
        'exit-card': 'exitScale 0.2s ease-in forwards',
        'fade-in': 'enterScale 0.4s ease-out forwards',
      },
    },
  },
  plugins: [],
};
