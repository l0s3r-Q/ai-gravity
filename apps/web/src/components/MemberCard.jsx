import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Sparkles } from 'lucide-react';
import Avatar from './Avatar.jsx';
import ConnectButton from './ConnectButton.jsx';
import { useI18n } from '../lib/i18n.jsx';

export default function MemberCard({ member, onConnectionChange, showConnect = true, compact = false }) {
  const { pick } = useI18n();
  const tier = member.tier || {};
  const isPaid = Number(tier.level || 0) > 0;

  return (
    <article className={`member-card ${compact ? 'member-card-compact' : ''}`}>
      <div className="member-top">
        <Link to={`/u/${member.id}`} className="member-avatar-link">
          <Avatar user={member} size={compact ? 50 : 64} />
        </Link>
        <div className="member-info">
          <div className="member-name-row">
            <Link to={`/u/${member.id}`} className="member-name">
              {member.name}
            </Link>
            {isPaid && (
              <span className="tier-pill" style={{ '--tier': tier.accent || '#C9FF3D' }}>
                <Sparkles size={11} /> {pick(tier, 'name') || tier.code}
              </span>
            )}
          </div>
          <p className="member-headline">{member.headline || [member.occupation, member.company].filter(Boolean).join(' · ') || 'AI 引力场成员'}</p>
        </div>
      </div>

      {!compact && member.bio && <p className="member-bio">{member.bio}</p>}

      <div className="member-tags">
        {(member.identity_tags || []).slice(0, compact ? 2 : 3).map((tag) => (
          <span key={tag} className="tag tag-identity">
            {tag}
          </span>
        ))}
        {(member.need_tags || []).slice(0, compact ? 1 : 2).map((tag) => (
          <span key={tag} className="tag tag-need">
            {tag}
          </span>
        ))}
      </div>

      <div className="member-foot">
        <div className="member-meta">
          {member.location && (
            <span>
              <MapPin size={13} /> {member.location}
            </span>
          )}
          {!compact && member.stats && (
            <span>
              {member.stats.accepted_connections} 位连接 · {member.stats.posts} 条动态
            </span>
          )}
        </div>
        {showConnect && (
          <ConnectButton
            target={member}
            status={member.connection_status}
            onChange={(next) => onConnectionChange?.(member.id, next)}
          />
        )}
      </div>
    </article>
  );
}
