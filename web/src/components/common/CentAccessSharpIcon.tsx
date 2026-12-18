import React from 'react';

interface CentAccessSharpIconProps {
  size?: number;
  className?: string;
}

export const CentAccessSharpIcon: React.FC<CentAccessSharpIconProps> = ({
  size = 48,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
    >
      <defs>
        <filter id={`${uid}-sparkle`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id={`${uid}-cyan`} x1="30" y1="80" x2="145" y2="175" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="45%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={`${uid}-blue`} x1="95" y1="75" x2="210" y2="175" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="65" y1="55" x2="175" y2="185" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
          <stop offset="40%" stopColor="#BAE6FD" stopOpacity="0.18" />
          <stop offset="75%" stopColor="#0284C7" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id={`${uid}-sheen`} x1="55" y1="60" x2="140" y2="145" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
          <stop offset="65%" stopColor="#E0F2FE" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`${uid}-rim`} x1="60" y1="50" x2="180" y2="190" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="30%" stopColor="#BAE6FD" stopOpacity="0.55" />
          <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      <g>
        <rect x="95" y="45" width="106" height="106" rx="0" transform="rotate(45 95 45)" fill={`url(#${uid}-cyan)`} />
        <rect x="145" y="45" width="106" height="106" rx="0" transform="rotate(45 145 45)" fill={`url(#${uid}-blue)`} />
        <rect
          x="120"
          y="37"
          width="117"
          height="117"
          rx="0"
          transform="rotate(45 120 37)"
          fill={`url(#${uid}-glass)`}
          stroke={`url(#${uid}-rim)`}
          strokeWidth="1.8"
          strokeLinejoin="miter"
        />
        <polygon points="120,37 154,71 94,176 37.3,119.7" fill={`url(#${uid}-sheen)`} />
        <g filter={`url(#${uid}-sparkle)`}>
          <ellipse cx="81" cy="83" rx="14" ry="1.6" transform="rotate(-45 81 83)" fill="#FFFFFF" fillOpacity="0.9" />
          <ellipse cx="159" cy="157" rx="15" ry="1.6" transform="rotate(-45 159 157)" fill="#FFFFFF" fillOpacity="0.95" />
        </g>
      </g>
    </svg>
  );
};
