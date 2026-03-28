import express from 'express';
import { authRequired, AuthedRequest } from '../middleware/auth';
import { MentorForm } from '../models/MentorForm';
import { User } from '../models/User';
import { Student } from '../models/Student';

const router = express.Router();

function isMentorRole(role?: string | null) {
  return role === 'mentor' || role === 'admin' || role === 'teacher' || role === 'counselor';
}

// Save or update mentor form (mentor only)
router.post('/', authRequired, async (req: AuthedRequest, res) => {
  try {
    const userCtx = req.user!;
    if (!isMentorRole(userCtx.role)) {
      return res.status(403).json({ ok: false, error: 'Only mentors may submit form' });
    }

    const payload = req.body || {};

    await MentorForm.findOneAndUpdate(
      { mentorId: userCtx.id },
      { $set: { data: payload } },
      { upsert: true, new: true }
    );

    return res.json({ ok: true, data: payload });
  } catch (err: any) {
    console.error('mentor-form POST / error', err);
    return res.status(500).json({ ok: false, error: String(err) });
  }
});

// Get mentor form (mentor themselves, admin, or their assigned students)
router.get('/:mentorId', authRequired, async (req: AuthedRequest, res) => {
  try {
    const userCtx = req.user!;
    const { mentorId } = req.params;

    let allow = false;
    if (userCtx.id === mentorId) allow = true;
    else if (userCtx.role === 'admin' || userCtx.role === 'counselor') allow = true;
    else if (userCtx.role === 'viewer') {
      const u = await User.findById(userCtx.id).lean();
      if (u) {
        const s = await Student.findOne({ email: u.email }).lean();
        const assignedMentorId = s?.mentorId ? s.mentorId.toString() : null;
        if (assignedMentorId && assignedMentorId === mentorId) allow = true;
      }
    }

    if (!allow) return res.status(403).json({ ok: false, error: 'Forbidden' });

    const mf = await MentorForm.findOne({ mentorId }).lean();
    if (!mf) return res.status(404).json({ ok: false, error: 'Not found' });

    return res.json({ ok: true, data: mf.data || {} });
  } catch (err: any) {
    console.error('mentor-form GET error', err);
    return res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
