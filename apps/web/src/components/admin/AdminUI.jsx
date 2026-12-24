import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Loader2, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';

export const yuan = (cents) => {
  const n = Number(cents || 0) / 100;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

export const toCents = (value) => Math.round(Number(value || 0) * 100);

export const pad = (n) => String(n).padStart(2, '0');

export function isoToLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToIso(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

export function AdminHeader({ kicker, title, desc, actions }) {
  return (
    <div className="admin-page-head">
      <div>
        {kicker && <span className="kicker">{kicker}</span>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </div>
  );
}

export function Panel({ title, desc, actions, children, className = '', padded = true }) {
  return (
    <section className={`admin-panel ${className}`}>
      {(title || actions) && (
        <div className="admin-panel-head">
          <div>
            {title && <h3>{title}</h3>}
            {desc && <p>{desc}</p>}
          </div>
          {actions && <div className="admin-panel-actions">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'admin-panel-body' : ''}>{children}</div>
    </section>
  );
}

export function StatusBadge({ tone = 'default', children }) {
  return <span className={`admin-badge admin-badge-${tone}`}>{children}</span>;
}

export function ExportButton({ path, label = '导出 CSV', fallbackName = 'export.csv' }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const handle = async () => {
    setLoading(true);
    try {
      await api.download(path, fallbackName);
      toast.success('导出成功');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={handle} disabled={loading}>
      {loading ? <Loader2 size={15} className="spin" /> : <Download size={15} />} {label}
    </button>
  );
}

export function AdminSearch({ value, onChange, placeholder = '搜索…', onEnter }) {
  return (
    <label className="admin-search">
      <Search size={16} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter?.();
        }}
        placeholder={placeholder}
      />
    </label>
  );
}

export function AdminPager({ page, hasMore, total, onPage, loading }) {
  if (!total && !hasMore) return null;
  return (
    <div className="admin-pager">
      <span>
        第 <b>{page}</b> 页 · 共 {total} 条
      </span>
      <div>
        <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>
          <ChevronLeft size={15} /> 上一页
        </button>
        <button type="button" className="btn btn-outline btn-sm" disabled={!hasMore || loading} onClick={() => onPage(page + 1)}>
          下一页 <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

export function AdminEmpty({ children = '暂无数据' }) {
  return <div className="admin-empty">{children}</div>;
}

export function Field({ label, hint, children, className = '', full = false }) {
  return (
    <label className={`field ${full ? 'field-full' : ''} ${className}`}>
      <span>{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="switch-row admin-switch-row">
      {label && <div><b>{label}</b></div>}
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
      <i className="switch-ui" />
    </label>
  );
}
