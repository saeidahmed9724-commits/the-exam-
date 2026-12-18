import React from 'react';

export type GlossyObjectType = 'crown' | 'shield' | 'target' | 'trophy' | 'star' | 'folder';

interface Glossy3DObjectProps {
  type: GlossyObjectType;
  className?: string;
  blurred?: boolean;
}

const Glossy3DObject: React.FC<Glossy3DObjectProps> = ({
  type,
  className = 'w-28 h-28',
  blurred = false,
}) => {
  const uid = React.useId().replace(/:/g, '');

  return (
    <div
      className={`glossy-3d-obj pointer-events-none select-none ${blurred ? 'glossy-3d-obj-blurred blur-[1.5px] opacity-80' : ''} ${className}`}
      style={{
        filter: blurred
          ? 'blur(2px) drop-shadow(0 18px 34px rgba(217, 13, 13, 0.55))'
          : 'drop-shadow(0 18px 30px rgba(217, 13, 13, 0.55))',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 160 160" fill="none" className="w-full h-full overflow-visible">
        <defs>
          <radialGradient id={`body-${uid}`} cx="32%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#FF7A7A" />
            <stop offset="28%" stopColor="#FF4B4B" />
            <stop offset="65%" stopColor="#D90D0D" />
            <stop offset="100%" stopColor="#4A0408" />
          </radialGradient>
          <linearGradient id={`rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F4F0F0" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#FF4B4B" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#2A0306" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={`deep-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8A0A0A" />
            <stop offset="100%" stopColor="#2A0306" />
          </linearGradient>
          <radialGradient id={`spec-${uid}`} cx="35%" cy="25%" r="45%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#FF4B4B" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#FF4B4B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {type === 'crown' && (
          <g>
            {/* Base Cushion */}
            <rect x="26" y="106" width="108" height="22" rx="11" fill={`url(#deep-${uid})`} stroke={`url(#rim-${uid})`} strokeWidth="2.5" />
            {/* Crown Body */}
            <path
              d="M28 108 L18 52 L54 76 L80 34 L106 76 L142 52 L132 108 Z"
              fill={`url(#body-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* Glossy Jewels */}
            <circle cx="80" cy="28" r="10" fill="#F4F0F0" stroke="#FF4B4B" strokeWidth="3" />
            <circle cx="18" cy="46" r="7.5" fill={`url(#body-${uid})`} stroke="#F4F0F0" strokeWidth="2" />
            <circle cx="142" cy="46" r="7.5" fill={`url(#body-${uid})`} stroke="#F4F0F0" strokeWidth="2" />
            {/* Specular highlight */}
            <path d="M40 94 C54 66 72 54 84 44 C78 66 64 84 48 98 Z" fill={`url(#spec-${uid})`} />
          </g>
        )}

        {type === 'shield' && (
          <g>
            <path
              d="M80 16 L134 36 V78 C134 114 108 136 80 146 C52 136 26 114 26 78 V36 Z"
              fill={`url(#body-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M80 28 L122 44 V78 C122 106 102 124 80 133 C58 124 38 106 38 78 V44 Z"
              fill={`url(#deep-${uid})`}
              opacity="0.55"
            />
            {/* Specular sweep */}
            <path d="M36 42 L78 26 L78 132 C54 122 36 104 36 78 Z" fill={`url(#spec-${uid})`} opacity="0.5" />
            {/* Glossy Off-White Checkmark */}
            <path
              d="M57 81 L73 97 L105 63"
              stroke="#F4F0F0"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {type === 'target' && (
          <g>
            <circle cx="80" cy="80" r="62" fill={`url(#body-${uid})`} stroke={`url(#rim-${uid})`} strokeWidth="3" />
            <circle cx="80" cy="80" r="44" fill="#F4F0F0" />
            <circle cx="80" cy="80" r="28" fill={`url(#body-${uid})`} />
            <circle cx="80" cy="80" r="12" fill="#F4F0F0" />
            {/* Glossy Dome Highlight */}
            <ellipse cx="62" cy="54" rx="28" ry="16" transform="rotate(-24 62 54)" fill={`url(#spec-${uid})`} />
            {/* Stylized 3D Dart */}
            <path d="M126 34 L82 78" stroke="#F4F0F0" strokeWidth="6" strokeLinecap="round" />
            <path d="M124 20 L126 34 L140 36 L130 44 L120 34 Z" fill="#FF4B4B" stroke="#F4F0F0" strokeWidth="2" />
          </g>
        )}

        {type === 'trophy' && (
          <g>
            {/* Handles */}
            <path d="M40 46 H22 C16 46 14 58 20 72 C25 83 36 86 44 86" stroke={`url(#body-${uid})`} strokeWidth="10" strokeLinecap="round" fill="none" />
            <path d="M120 46 H138 C144 46 146 58 140 72 C135 83 124 86 116 86" stroke={`url(#body-${uid})`} strokeWidth="10" strokeLinecap="round" fill="none" />
            {/* Cup */}
            <path
              d="M38 30 H122 V68 C122 94 104 108 80 108 C56 108 38 94 38 68 Z"
              fill={`url(#body-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3"
            />
            {/* Stem & Base */}
            <rect x="70" y="106" width="20" height="22" rx="4" fill={`url(#deep-${uid})`} />
            <rect x="46" y="124" width="68" height="16" rx="8" fill={`url(#body-${uid})`} stroke={`url(#rim-${uid})`} strokeWidth="2.5" />
            {/* Glossy Reflection */}
            <path d="M48 38 H66 V76 C66 86 58 92 50 92 C48 80 48 60 48 38 Z" fill={`url(#spec-${uid})`} />
            {/* Off-white star */}
            <path d="M80 50 L84 60 L95 61 L87 68 L89 79 L80 73 L71 79 L73 68 L65 61 L76 60 Z" fill="#F4F0F0" />
          </g>
        )}

        {type === 'star' && (
          <g>
            <path
              d="M80 14 L98 54 L142 60 L110 90 L118 134 L80 113 L42 134 L50 90 L18 60 L62 54 Z"
              fill={`url(#body-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M80 22 L92 56 L62 66 L44 62 Z" fill={`url(#spec-${uid})`} />
          </g>
        )}

        {type === 'folder' && (
          <g>
            {/* Back Tab */}
            <path
              d="M18 42 C18 33 25 26 34 26 H64 L76 40 H126 C135 40 142 47 142 56 V118 C142 127 135 134 126 134 H34 C25 134 18 127 18 118 Z"
              fill={`url(#deep-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="2.5"
            />
            {/* Front Glossy Cover */}
            <rect
              x="18"
              y="52"
              width="124"
              height="82"
              rx="16"
              fill={`url(#body-${uid})`}
              stroke={`url(#rim-${uid})`}
              strokeWidth="3"
            />
            {/* Off-white Paper peeking */}
            <rect x="34" y="42" width="92" height="12" rx="6" fill="#F4F0F0" opacity="0.92" />
            {/* Glossy Highlight */}
            <ellipse cx="56" cy="76" rx="34" ry="14" transform="rotate(-14 56 76)" fill={`url(#spec-${uid})`} />
          </g>
        )}
      </svg>
    </div>
  );
};

export default Glossy3DObject;
