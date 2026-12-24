import crypto from 'node:crypto';
import fs from 'node:fs';
import { getPaymentConfig } from '../lib/settings.js';
import { ApiError, randomToken } from '../lib/util.js';

const WECHAT_API = 'https://api.mch.weixin.qq.com';

function requireConfig() {
  const cfg = getPaymentConfig();
  if (!cfg.wechat_enabled) throw new ApiError(400, '微信支付未启用');
  if (!cfg.app_id || !cfg.mch_id || !cfg.serial_no || !cfg.private_key_path || !cfg.api_v3_key) {
    throw new ApiError(500, '微信支付配置不完整，请检查服务端环境变量');
  }
  return cfg;
}

function loadPrivateKey(path) {
  try {
    return fs.readFileSync(path, 'utf8');
  } catch (error) {
    throw new ApiError(500, `无法读取微信支付商户私钥：${error.message}`);
  }
}

function rsaSign(privateKeyPem, message) {
  return crypto.createSign('RSA-SHA256').update(message).sign(privateKeyPem, 'base64');
}

function authorizationHeader(cfg, method, urlPath, bodyString, privateKey) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomToken(16);
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonce}\n${bodyString}\n`;
  const signature = rsaSign(privateKey, message);
  return (
    'WECHATPAY2-SHA256-RSA2048 ' +
    `mchid="${cfg.mch_id}",nonce_str="${nonce}",timestamp="${timestamp}",` +
    `serial_no="${cfg.serial_no}",signature="${signature}"`
  );
}

async function wechatRequest(method, urlPath, payload) {
  const cfg = requireConfig();
  const privateKey = loadPrivateKey(cfg.private_key_path);
  const bodyString = payload ? JSON.stringify(payload) : '';
  const response = await fetch(`${WECHAT_API}${urlPath}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: authorizationHeader(cfg, method, urlPath, bodyString, privateKey),
    },
    body: bodyString || undefined,
  });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!response.ok) {
    throw new ApiError(502, data.message || data.code || `微信支付下单失败（${response.status}）`, 'WECHAT_PAY_ERROR', data);
  }
  return data;
}

function baseOrderPayload(cfg, { order_no, description, amount_cents }) {
  return {
    appid: cfg.app_id,
    mchid: cfg.mch_id,
    description: description.slice(0, 120),
    out_trade_no: order_no,
    notify_url: cfg.notify_url,
    amount: { total: Number(amount_cents), currency: 'CNY' },
  };
}

/** Native 扫码支付（Web 端展示二维码） */
export async function createNativeOrder(params) {
  const cfg = requireConfig();
  const data = await wechatRequest('POST', '/v3/pay/transactions/native', baseOrderPayload(cfg, params));
  return { code_url: data.code_url };
}

/** JSAPI 支付（微信小程序 / 公众号内调起） */
export async function createJsapiOrder(params) {
  const cfg = requireConfig();
  if (!params.openid) throw new ApiError(400, '缺少微信 openid，无法发起小程序支付');
  const payload = { ...baseOrderPayload(cfg, params), payer: { openid: params.openid } };
  const data = await wechatRequest('POST', '/v3/pay/transactions/jsapi', payload);
  return { prepay_id: data.prepay_id, pay_params: buildJsapiPayParams(data.prepay_id) };
}

export function buildJsapiPayParams(prepayId) {
  const cfg = requireConfig();
  const privateKey = loadPrivateKey(cfg.private_key_path);
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = randomToken(16);
  const pkg = `prepay_id=${prepayId}`;
  const message = `${cfg.app_id}\n${timeStamp}\n${nonceStr}\n${pkg}\n`;
  const paySign = rsaSign(privateKey, message);
  return { timeStamp, nonceStr, package: pkg, signType: 'RSA', paySign };
}

/** AES-256-GCM 解密支付回调 resource */
export function decryptNotifyResource(resource) {
  const cfg = requireConfig();
  const key = Buffer.from(cfg.api_v3_key, 'utf8');
  if (key.length !== 32) throw new ApiError(500, 'WECHAT_API_V3_KEY 必须为 32 字节');
  const ciphertext = Buffer.from(resource.ciphertext, 'base64');
  const authTag = ciphertext.subarray(ciphertext.length - 16);
  const data = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(resource.nonce, 'utf8'));
  decipher.setAuthTag(authTag);
  if (resource.associated_data) decipher.setAAD(Buffer.from(resource.associated_data, 'utf8'));
  const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

/**
 * 验证微信支付回调签名。配置 WECHAT_PLATFORM_CERT_PATH（微信支付平台证书）后启用；
 * 未配置时仅解密并记录，生产环境必须配置证书或改用微信支付公钥验签。
 */
export function verifyNotifySignature(headers, rawBody) {
  const certPath = process.env.WECHAT_PLATFORM_CERT_PATH || '';
  if (!certPath) return { verified: false, reason: 'platform_cert_not_configured' };
  const timestamp = headers['wechatpay-timestamp'];
  const nonce = headers['wechatpay-nonce'];
  const signature = headers['wechatpay-signature'];
  if (!timestamp || !nonce || !signature) return { verified: false, reason: 'missing_signature_headers' };
  const message = `${timestamp}\n${nonce}\n${rawBody}\n`;
  try {
    const cert = fs.readFileSync(certPath, 'utf8');
    const ok = crypto.createVerify('RSA-SHA256').update(message).verify(cert, signature, 'base64');
    return { verified: ok, reason: ok ? 'ok' : 'signature_mismatch' };
  } catch (error) {
    return { verified: false, reason: `verify_error:${error.message}` };
  }
}
