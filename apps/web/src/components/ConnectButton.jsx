import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Clock3, Loader2, UserPlus, Users } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';

export default function ConnectButton({ target, status = { status: 'none' }, onChange, size = 'sm', className = '' }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  if (user && Number(user.id) === Number(target.id)) return null;

  const current = status?.status || 'none';
  const disabledByPrivacy = target.privacy?.allow_connect === false && current !== 'accepted';
  const btnSize = size === 'md' ? 'btn-md' : 'btn-sm';

  const requireLogin = () => {
    navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
  };

  const submit = async () => {
    setLoading(true);
    try {
      const data = await api.post('/connections', { user_id: target.id, message });
      toast.success(data.message || '连接申请已发送');
      onChange?.({ status: data.status, connection_id: data.connection_id });
      setOpen(false);
      setMessage('');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  const accept = async () => {
    setLoading(true);
    try {
      const data = await api.patch(`/connections/${status.connection_id}`, { action: 'accept' });
      toast.success('已建立连接');
      onChange?.({ status: data.status, connection_id: data.connection_id });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (current === 'accepted') {
    return (
      <button type="button" className={`btn btn-connected ${btnSize} ${className}`} disabled>
        <Check size={15} /> {t('conn.accepted')}
      </button>
    );
  }
  if (current === 'pending_out') {
    return (
      <button type="button" className={`btn btn-outline ${btnSize} ${className}`} disabled>
        <Clock3 size={15} /> {t('conn.pending_out')}
      </button>
    );
  }
  if (current === 'pending_in') {
    return (
      <button type="button" className={`btn btn-primary ${btnSize} ${className}`} onClick={accept} disabled={loading}>
        {loading ? <Loader2 size={15} className="spin" /> : <Users size={15} />} {t('conn.pending_in')}
      </button>
    );
  }
  if (disabledByPrivacy) {
    return (
      <button type="button" className={`btn btn-outline ${btnSize} ${className}`} disabled>
        暂未开放连接
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        className={`btn btn-primary ${btnSize} ${className}`}
        onClick={() => (user ? setOpen(true) : requireLogin())}
      >
        <UserPlus size={15} /> {current === 'rejected' ? t('conn.rejected') : t('conn.none')}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`与 ${target.name} 建立连接`}
        subtitle={target.headline || target.occupation}
        size="sm"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={loading}>
              {loading ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
              发送连接申请
            </button>
          </div>
        }
      >
        <label className="field">
          <span>打个招呼（选填）</span>
          <textarea
            className="textarea"
            rows={3}
            maxLength={200}
            placeholder="简单介绍自己，或者说说你想聊什么…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <p className="hint">对方通过后，你们会出现在彼此的人脉列表中。</p>
      </Modal>
    </>
  );
}
