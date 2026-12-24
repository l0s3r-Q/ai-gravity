import { Router } from 'express';
import { authRequired } from '../lib/auth.js';
import { ApiError, route } from '../lib/util.js';
import { getTicket, listMyRegistrations } from '../services/events.js';

const router = Router();

router.get('/', authRequired, route((req, res) => {
  res.json({ tickets: listMyRegistrations(req.user.id) });
}));

router.get('/:id', authRequired, route(async (req, res) => {
  const ticket = await getTicket(Number(req.params.id), req.user);
  if (ticket.status === 'cancelled' && req.user.role !== 'admin') {
    throw new ApiError(400, '该票券已取消');
  }
  res.json({ ticket });
}));

export default router;
