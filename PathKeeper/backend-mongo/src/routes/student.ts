import { Router } from 'express';
import { authRequired, AuthedRequest } from '../middleware/auth';
import { User } from '../models/User';
import { Student } from '../models/Student';
import { getStudentMentor } from '../controllers/assignmentController';

const router = Router();

// Student APIs
router.get('/mentor', authRequired, async (req: AuthedRequest, res, next) => {
  try {
    if (req.user?.role !== 'viewer' && req.user?.kind !== 'student') {
      return res.status(403).json({ ok: false, error: 'Student role required' });
    }

    // Prefer JWT sub (Student._id). Fallback: resolve by email.
    let studentId = req.user?.sub;
    if (!studentId) {
      const u = await User.findById(req.user!.id).lean();
      if (!u) return res.status(404).json({ ok: false, error: 'User not found' });
      const s = await Student.findOne({ email: u.email }).lean();
      if (!s?._id) return res.status(404).json({ ok: false, error: 'Student record not found' });
      studentId = s._id.toString();
    }

    (req as any).studentId = studentId;
    return getStudentMentor(req, res, next);
  } catch (e) {
    next(e);
  }
});

export default router;
