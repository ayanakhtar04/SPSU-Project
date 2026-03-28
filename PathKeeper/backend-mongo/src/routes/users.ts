import { Router } from 'express';
import { authRequired, requireCounselor, AuthedRequest } from '../middleware/auth';
import { User } from '../models/User';

const router = Router();

// Counselor-only: list users (mentors/teachers) for assignment UI
router.get('/', authRequired, requireCounselor, async (req: AuthedRequest, res) => {
  try {
    const role = req.query.role ? String(req.query.role) : undefined;
    const query: any = {};
    if (role) query.role = role;

    const users = await User.find(query).select('name email role').sort({ createdAt: -1 }).lean();
    return res.json({
      ok: true,
      users: users.map((u: any) => ({ id: u._id.toString(), name: u.name, email: u.email, role: u.role })),
    });
  } catch (e: any) {
    console.error('users:list error', e);
    return res.status(500).json({ ok: false, error: 'Failed to list users' });
  }
});

export default router;
