import React from 'react';

interface PearsLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom geometric Pears brand mark (clean minimalist pear silhouette + leaf).
 */
export function PearsLogo({ size = 24, className = '' }: PearsLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="7" fill="currentColor" />
      {/* Leaf */}
      <path
        d="M15.2 6.2C16.8 5.2 18.8 5.2 19.6 6.2C18.9 7.5 17.2 8.2 15.4 7.7C15.1 7.3 15 6.7 15.2 6.2Z"
        fill="#FFFFFF"
      />
      {/* Stem */}
      <path
        d="M14 6.5V9.1"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Minimalist Pear Body */}
      <path
        d="M14 9C11.9 9 10.9 10.6 10.5 12.4C10.1 14.1 8.5 15.4 8.5 17.8C8.5 20.6 10.8 22.5 14 22.5C17.2 22.5 19.5 20.6 19.5 17.8C19.5 15.4 17.9 14.1 17.5 12.4C17.1 10.6 16.1 9 14 9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
