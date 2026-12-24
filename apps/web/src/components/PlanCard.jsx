import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { formatMoney } from '../lib/format.js';
import { useI18n } from '../lib/i18n.jsx';

function periodLabel(days, lang) {
  if (days >= 360) return lang === 'en' ? '/year' : '/年';
  if (days >= 28) return lang === 'en' ? '/month' : '/月';
  if (days > 0) return lang === 'en' ? `/${days} days` : `/${days} 天`;
  return '';
}

export default function PlanCard({
  plan,
  dark = false,
  selected = false,
  current = false,
  onSelect,
  ctaLabel,
  compact = false,
  loading = false,
}) {
  const { lang, pick, t } = useI18n();
  const isFree = Number(plan.price_cents) === 0;
  const featured = Boolean(plan.recommended) && !dark;
  const benefits = (plan.benefits || []).slice(0, compact ? 4 : 20);
  const benefitText = (b) => (lang === 'en' ? b.en || b.zh : b.zh);

  return (
    <article
      className={[
        'plan-card',
        dark ? 'plan-card-dark' : '',
        plan.recommended ? 'plan-card-recommended' : '',
        selected ? 'plan-card-selected' : '',
        current ? 'plan-card-current' : '',
        compact ? 'plan-card-compact' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--plan-accent': plan.accent || '#C9FF3D' }}
    >
      <div className="plan-top">
        <div className="plan-name-row">
          <h3>{pick(plan, 'name')}</h3>
          {plan.recommended && (
            <span className="plan-ribbon">
              <Sparkles size={12} /> {lang === 'en' ? 'Most popular' : '最受欢迎'}
            </span>
          )}
          {current && <span className="plan-current-tag">{lang === 'en' ? 'Current plan' : '当前方案'}</span>}
        </div>
        <p className="plan-tagline">{pick(plan, 'tagline')}</p>
      </div>

      <div className="plan-price-row">
        {isFree ? (
          <span className="plan-price">{lang === 'en' ? 'Free' : '免费'}</span>
        ) : (
          <>
            <span className="plan-price">{formatMoney(plan.price_cents)}</span>
            <span className="plan-period">{periodLabel(plan.duration_days, lang)}</span>
            {plan.original_price_cents > plan.price_cents && (
              <s className="plan-original">{formatMoney(plan.original_price_cents)}</s>
            )}
          </>
        )}
      </div>
      {!isFree && plan.duration_days >= 360 && plan.level >= 1 && (
        <p className="plan-saving">
          {lang === 'en'
            ? `About ${formatMoney(Math.round(plan.price_cents / 12))}/month · billed annually`
            : `约 ${formatMoney(Math.round(plan.price_cents / 12))}/月 · 按年付费`}
        </p>
      )}

      {onSelect && (
        <button
          type="button"
          className={`btn btn-block ${dark ? (plan.recommended ? 'btn-primary' : 'btn-lime') : plan.recommended ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => onSelect(plan)}
          disabled={loading}
        >
          {ctaLabel || (isFree ? lang === 'en' ? 'Start free' : '免费加入' : lang === 'en' ? 'Choose this plan' : '选择此方案')}
        </button>
      )}

      <ul className="plan-benefits">
        {benefits.map((b, i) => (
          <li key={`${benefitText(b)}-${i}`}>
            <span className="plan-check" style={{ background: plan.recommended && dark ? 'rgba(10,11,15,.12)' : undefined }}>
              <Check size={13} />
            </span>
            <span>{benefitText(b)}</span>
          </li>
        ))}
      </ul>
      {compact && (plan.benefits || []).length > benefits.length && (
        <p className="plan-more">+{(plan.benefits || []).length - benefits.length} {lang === 'en' ? 'more benefits' : '项权益'}</p>
      )}
    </article>
  );
}
