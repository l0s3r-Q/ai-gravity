import React, { useEffect, useState } from 'react';
import { assetUrl } from '../lib/format.js';

const GRADIENTS = [
  ['#5B6CFF', '#C9FF3D'],
  ['#FF6B4A', '#FFD166'],
  ['#1FBF75', '#9BE7FF'],
  ['#A78BFA', '#FF8FB1'],
  ['#0EA5E9', '#C9FF3D'],
  ['#F59E0B', '#EF4444'],
  ['#14B8A6', '#6366F1'],
  ['#EC4899', '#8B5CF6'],
];

function hashCode(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) hash = (hash * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export function initials(name = '') {
  const clean = String(name).trim();
  if (!clean) return 'AG';
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 1);
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Avatar({ user, name, src, size = 44, className = '', style, square = false }) {
  const displayName = name || user?.name || '';
  const rawSrc = src ?? user?.avatar ?? '';
  const url = rawSrc ? assetUrl(rawSrc) : '';
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const idx = hashCode(displayName || 'AG') % GRADIENTS.length;
  const [c1, c2] = GRADIENTS[idx];
  const fontSize = Math.max(12, Math.round(size * 0.38));
  return (
    <span
      className={`avatar ${square ? 'avatar-square' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: square ? Math.round(size * 0.28) : '50%',
        fontSize,
        background: url && !failed ? '#E7E5DC' : `linear-gradient(135deg, ${c1}, ${c2})`,
        ...style,
      }}
      title={displayName}
    >
      {url && !failed ? (
        <img src={url} alt={displayName} onError={() => setFailed(true)} />
      ) : (
        <span className="avatar-initials">{initials(displayName)}</span>
      )}
    </span>
  );
}
