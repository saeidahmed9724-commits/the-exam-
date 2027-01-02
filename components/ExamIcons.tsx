import React from 'react';

const Icon: React.FC<{ size?: number; children: React.ReactNode }> = ({ size = 18, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const CheckIcon = () => <Icon><path d="M20 6 9 17l-5-5" /></Icon>;
/** Check that draws itself when it appears. */
export const DrawnCheck = () => <span className="xb-draw"><Icon><path pathLength={1} d="M20 6 9 17l-5-5" /></Icon></span>;
export const CrossIcon = () => <Icon><path d="M18 6 6 18M6 6l12 12" /></Icon>;
export const FlagIcon = () => <Icon size={14}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7" /></Icon>;
