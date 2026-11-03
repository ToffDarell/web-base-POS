'use client';

import React from 'react';

interface BklitRingMeterProps {
  value: number; // 0 - 100
  size?: number;
  strokeWidth?: number;
  color?: string;
  backgroundColor?: string;
  label?: string;
  sublabel?: string;
  className?: string;
}

export const BklitRingMeter: React.FC<BklitRingMeterProps> = ({
  value,
  size = 80,
  strokeWidth = 7,
  color = '#10b981',
  backgroundColor = '#e4e4e7', // zinc-200
  label,
  sublabel,
  className = '',
}) => {
  const clampedValue = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedValue / 100) * circumference;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <svg
        width={size}
        height={size}
        className="-rotate-90 transform"
        aria-hidden="true"
      >
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={backgroundColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      {/* Center label */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-xs font-bold text-zinc-900">
          {label !== undefined ? label : `${Math.round(clampedValue)}%`}
        </span>
        {sublabel && (
          <span className="text-[9px] font-medium text-zinc-400">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};
