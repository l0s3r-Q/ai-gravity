import React from 'react';

export default function Logo({ color = 'white', compact = false, className = '' }) {
  const ink = color === 'ink';
  return (
    <span className={`logo ${ink ? 'logo-ink' : ''} ${className}`}>
      <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true" className="logo-mark">
        <ellipse cx="20" cy="20" rx="17" ry="7.2" fill="none" stroke="currentColor" strokeWidth="1.8" transform="rotate(-28 20 20)" opacity="0.9" />
        <ellipse cx="20" cy="20" rx="17" ry="7.2" fill="none" stroke="currentColor" strokeWidth="1.2" transform="rotate(38 20 20)" opacity="0.35" />
        <circle cx="20" cy="20" r="5.2" fill="#C9FF3D" />
        <circle cx="33.2" cy="11.2" r="2" fill="currentColor" />
      </svg>
      {!compact && (
        <span className="logo-text">
          <b>GRAVITY</b>
          <small>AI COMMUNITY</small>
        </span>
      )}
    </span>
  );
}
