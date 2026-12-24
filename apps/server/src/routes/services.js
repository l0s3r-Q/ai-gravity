import { Router } from 'express';
import { all, parseJson } from '../lib/db.js';
import { route } from '../lib/util.js';

const router = Router();

function normalizeService(row) {
  return { ...row, deliverables: parseJson(row.deliverables, []), featured: Boolean(row.featured), active: Boolean(row.active) };
}

function normalizeCase(row) {
  return { ...row, metrics: parseJson(row.metrics, []), tags: parseJson(row.tags, []), active: Boolean(row.active) };
}

router.get('/', route((_req, res) => {
  const services = all('SELECT * FROM services WHERE active = 1 ORDER BY sort ASC, id ASC').map(normalizeService);
  const cases = all('SELECT * FROM cases WHERE active = 1 ORDER BY sort ASC, id ASC').map(normalizeCase);
  res.json({ services, cases });
}));

export default router;
