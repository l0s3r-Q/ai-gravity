import React from 'react';

export default function CoverArt({ style = 'aurora', category, className = '', children }) {
  return (
    <div className={`cover cover-${style} ${className}`}>
      <svg className="cover-art" viewBox="0 0 600 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`cg-${style}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        <circle cx="470" cy="70" r="150" fill={`url(#cg-${style})`} />
        <ellipse cx="430" cy="180" rx="230" ry="82" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1.4" transform="rotate(-22 430 180)" />
        <ellipse cx="430" cy="180" rx="170" ry="58" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" transform="rotate(24 430 180)" />
        <circle cx="430" cy="180" r="18" fill="rgba(255,255,255,0.9)" opacity="0.9" />
        <circle cx="598" cy="138" r="5" fill="currentColor" opacity="0.9" />
        <path d="M0 250 C 120 210, 220 290, 340 250 S 520 210, 600 250 L600 320 L0 320 Z" fill="rgba(0,0,0,0.12)" />
      </svg>
      <div className="cover-grain" />
      {category && <span className="cover-category">{category}</span>}
      {children}
    </div>
  );
}
