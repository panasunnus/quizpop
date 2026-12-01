import React from 'react';

interface CountdownRingProps {
  remaining: number;
  total: number;
  size?: number;
}

export const CountdownRing: React.FC<CountdownRingProps> = ({
  remaining,
  total,
  size = 96,
}) => {
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const urgent = remaining <= 5 && remaining > 0;

  return (
    <div
      className={`relative flex items-center justify-center ${urgent ? 'animate-pulse' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="rgba(0,0,0,0.25)"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={urgent ? '#fb7185' : '#fbbf24'}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="transition-all duration-300 ease-linear"
        />
      </svg>
      <span
        className={`font-display absolute text-2xl font-bold ${
          urgent ? 'text-rose-200' : 'text-white'
        }`}
      >
        {Math.max(0, Math.ceil(remaining))}
      </span>
    </div>
  );
};
