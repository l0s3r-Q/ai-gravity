import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, QrCode, ShieldCheck } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';

export default function PaymentModal({ open, payment, order, title, onClose, onPaid, paidNote }) {
  const { t } = useI18n();
  const toast = useToast();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const pollRef = useRef(null);
  const orderId = order?.id || payment?.order_id;
  const amount = order?.amount_cents ?? payment?.amount_cents ?? 0;
  const orderNo = order?.order_no ?? payment?.order_no ?? '';
  const mode = payment?.mode || 'mock';

  useEffect(() => {
    if (open) {
      setStatus('idle');
      setError('');
      setResult(null);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [open, orderId]);

  const finish = useCallback(
    (data) => {
      setStatus('success');
      setResult(data);
      if (pollRef.current) clearInterval(pollRef.current);
      toast.success(t('payment.success'));
      onPaid?.(data);
    },
    [onPaid, t, toast],
  );

  const pollStatus = useCallback(async () => {
    if (!orderId) return;
    try {
      const data = await api.get(`/orders/${orderId}`);
      if (data.order?.status === 'paid') finish(data);
    } catch {
      /* keep polling */
    }
  }, [orderId, finish]);

  useEffect(() => {
    if (open && status === 'idle' && mode === 'wechat') {
      pollRef.current = setInterval(pollStatus, 2500);
      return () => {
        if (pollRef.current) clearInterval(pollRef.current);
      };
    }
    return undefined;
  }, [open, status, mode, pollStatus]);

  const mockPay = async () => {
    if (!orderId) return;
    setStatus('paying');
    setError('');
    try {
      const data = await api.post(`/orders/${orderId}/mock-pay`, {});
      finish(data);
    } catch (e) {
      setStatus('error');
      setError(e.message);
      toast.error(e.message);
    }
  };

  if (!payment && !order) return null;

  return (
    <Modal open={open} onClose={status === 'paying' ? undefined : onClose} title={title || t('payment.title')} size="sm">
      <div className="pay-box">
        <div className="pay-summary">
          <div>
            <span className="pay-label">{t('payment.orderNo')}</span>
            <code>{orderNo}</code>
          </div>
          <div className="pay-amount-wrap">
            <span className="pay-label">{t('payment.amount')}</span>
            <strong className="pay-amount">{formatMoney(amount)}</strong>
          </div>
        </div>

        {status === 'success' ? (
          <div className="pay-success">
            <span className="pay-success-icon">
              <CheckCircle2 size={34} />
            </span>
            <h4>{t('payment.success')}</h4>
            <p>{paidNote || '订单已完成，权益已同步到你的账户。'}</p>
          </div>
        ) : mode === 'mock' ? (
          <>
            <div className="pay-mock-note">
              <ShieldCheck size={18} />
              <div>
                <b>{t('payment.mock')}</b>
                <p>{payment?.message || '当前未配置微信支付商户参数，开发环境可使用模拟支付跑通完整流程。'}</p>
              </div>
            </div>
            {error && <div className="form-error">{error}</div>}
            <button type="button" className="btn btn-primary btn-block btn-lg" onClick={mockPay} disabled={status === 'paying'}>
              {status === 'paying' ? <Loader2 size={18} className="spin" /> : null}
              {status === 'paying' ? t('common.processing') : `${t('payment.payNow')} · ${formatMoney(amount)}`}
            </button>
            <p className="pay-foot-note">微信支付 v3 已预留 Native / JSAPI 接口，配置商户参数后自动切换为真实支付。</p>
          </>
        ) : (
          <>
            <div className="pay-qr">
              <div className="pay-qr-head">
                <QrCode size={18} />
                <span>{t('payment.wechatScan')}</span>
              </div>
              {payment?.qr_data_url ? (
                <img src={payment.qr_data_url} alt="微信支付二维码" />
              ) : (
                <div className="pay-qr-fallback">请在微信小程序内完成支付</div>
              )}
              <p>{t('payment.processing')}</p>
            </div>
            {error && <div className="form-error">{error}</div>}
            <button type="button" className="btn btn-outline btn-block" onClick={pollStatus}>
              {t('payment.iPaid')}
            </button>
          </>
        )}
        {status !== 'success' && (
          <button type="button" className="pay-cancel" onClick={onClose} disabled={status === 'paying'}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </Modal>
  );
}
