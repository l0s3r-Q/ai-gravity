import { Router } from 'express';
import { getSetting } from '../lib/settings.js';
import { paymentMeta } from '../services/payments.js';

const router = Router();

export const OPTIONS = {
  identity_tags: [
    'AI 创业者',
    '开发者',
    '产品经理',
    '设计师',
    '投资人',
    '研究者',
    '高校学生',
    '内容创作者',
    '企业数字化负责人',
    '出海业务负责人',
  ],
  need_tags: [
    '寻找技术合伙人',
    '寻找商业合伙人',
    '寻找项目投资',
    'AI 技术交流',
    '企业 AI 转型咨询',
    '出海资源对接',
    '线下活动合作',
    '招聘与求职',
    '产品内测共创',
    '供应链与渠道',
  ],
  skills: ['LLM 应用', 'Agent', 'RAG', 'Python', 'React', '增长', '品牌', '融资', '产品设计', '出海'],
  cities: ['北京', '上海', '深圳', '广州', '杭州', '成都', '香港', '新加坡', '远程'],
  post_types: ['update', 'resource', 'cofounder', 'question', 'recruit'],
  event_categories: ['Meetup', 'Workshop', 'Summit', 'Demo Day', 'Brunch'],
  budgets: ['< ¥5 万', '¥5–20 万', '¥20–50 万', '¥50 万以上', '暂不确定'],
  timelines: ['1 个月内', '1–3 个月', '3–6 个月', '半年以上', '持续观察'],
};

router.get('/', (_req, res) => {
  res.json({
    site: getSetting('site', {}),
    options: OPTIONS,
    payment: paymentMeta(),
  });
});

export default router;
