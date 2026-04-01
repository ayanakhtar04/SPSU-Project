import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { signToken, authRequired, AuthedRequest } from '../middleware/auth';
import { Student } from '../models/Student';
import { CONFIG } from '../config/env';

const router = Router();

async function createUserWithRole(name: string, email: string, password: string, role: string) {
  const existing = await User.findOne({ email });
  if (existing) throw Object.assign(new Error('Email already in use'), { status: 400 });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role });
  return user;
}

async function loginWithRole(email: string, password: string, expectedRoles: string[]) {
  const user = await User.findOne({ email });
  if (!user || !expectedRoles.includes(user.role)) throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  const kind = user.role === 'viewer' ? 'student' : 'user';
  // For students, also include sub = Student._id so mentee form can key by student id
  let sub: string | undefined;
  if (kind === 'student') {
    let s = await Student.findOne({ email: user.email }).lean();
    if (!s) {
      const created = await Student.create({
        name: user.name,
        email: user.email,
        studentCode: `STU-${user._id.toString().slice(-6)}`,
        program: 'B.Tech',
        year: 1,
      });
      s = created.toObject ? created.toObject() : (created as any);
    }
    if (s && (s as any)._id) sub = (s as any)._id.toString();
  }
  const token = signToken({ id: user._id.toString(), role: user.role, kind, ...(sub && { sub }) });
  return { user, token, kind };
}

// Student signup/login
router.post('/student/signup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, studentCode, program, year } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ ok: false, error: 'Missing fields' });
    const user = await createUserWithRole(name, email, password, 'viewer');
    // Also create a Student record linked by email for dashboards
    const student = await Student.create({
      name,
      email,
      studentCode: studentCode || `STU-${user._id.toString().slice(-6)}`,
      program: program || 'B.Tech',
      year: year || 1,
    });
    const token = signToken({ id: user._id.toString(), role: user.role, kind: 'student', sub: student._id.toString() });
    return res.json({ ok: true, token, student: { id: user._id, name: user.name, email: user.email } });
  } catch (e) { next(e); }
});

router.post('/student/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body || {};
    const { user, token } = await loginWithRole(email, password, ['viewer']);
    return res.json({ ok: true, token, student: { id: user._id, name: user.name, email: user.email } });
  } catch (e) { next(e); }
});

// Mentor/teacher signup/login
router.post('/mentor/signup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ ok: false, error: 'Missing fields' });
    const user = await createUserWithRole(name, email, password, 'mentor');
    const token = signToken({ id: user._id.toString(), role: user.role, kind: 'user' });
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

router.post('/mentor/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body || {};
    const { user, token } = await loginWithRole(email, password, ['mentor']);
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

router.post('/teacher/signup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ ok: false, error: 'Missing fields' });
    const user = await createUserWithRole(name, email, password, 'teacher');
    const token = signToken({ id: user._id.toString(), role: user.role, kind: 'user' });
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

router.post('/teacher/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body || {};
    const { user, token } = await loginWithRole(email, password, ['teacher']);
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

// Coordinator (formerly counselor) signup/login
const coordinatorSignupHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, signupSecret } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ ok: false, error: 'Missing fields' });
    if (CONFIG.COORDINATOR_SIGNUP_SECRET && String(signupSecret || '') !== CONFIG.COORDINATOR_SIGNUP_SECRET) {
      return res.status(403).json({ ok: false, error: 'Coordinator signup disabled' });
    }
    const user = await createUserWithRole(name, email, password, 'coordinator');
    const token = signToken({ id: user._id.toString(), role: user.role, kind: 'user' });
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
};

const coordinatorLoginHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body || {};
    const { user, token } = await loginWithRole(email, password, ['coordinator', 'counselor']);
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
};

router.post('/coordinator/signup', coordinatorSignupHandler);
router.post('/coordinator/login', coordinatorLoginHandler);

// Legacy counselor endpoints (aliases)
router.post('/counselor/signup', coordinatorSignupHandler);
router.post('/counselor/login', coordinatorLoginHandler);

// Generic admin / user login maps to /auth/login
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body || {};
    const { user, token } = await loginWithRole(email, password, ['admin', 'mentor', 'teacher', 'coordinator', 'counselor']);
    return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { next(e); }
});

// /auth/me, /auth/me (PATCH), /auth/me/password
router.get('/me', authRequired, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const u = await User.findById(req.user!.id);
    if (!u) return res.status(404).json({ ok: false, error: 'User not found' });
    return res.json({ ok: true, user: { id: u._id, name: u.name, email: u.email, role: u.role } });
  } catch (e) { next(e); }
});

router.patch('/me', authRequired, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const { name, email } = req.body || {};
    const u = await User.findByIdAndUpdate(req.user!.id, { $set: { ...(name && { name }), ...(email && { email }) } }, { new: true });
    if (!u) return res.status(404).json({ ok: false, error: 'User not found' });
    return res.json({ ok: true, user: { id: u._id, name: u.name, email: u.email, role: u.role } });
  } catch (e) { next(e); }
});

router.post('/me/password', authRequired, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const u = await User.findById(req.user!.id);
    if (!u) return res.status(404).json({ ok: false, error: 'User not found' });
    const ok = await bcrypt.compare(currentPassword || '', u.passwordHash);
    if (!ok) return res.status(400).json({ ok: false, error: 'Current password incorrect' });
    u.passwordHash = await bcrypt.hash(newPassword, 10);
    await u.save();
    return res.json({ ok: true, requireRelogin: true });
  } catch (e) { next(e); }
});

// Simple helper used by some admin UIs: list students via auth API (optional)
router.get('/students', authRequired, async (_req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const users = await User.find({ role: 'viewer' }).select('name email').lean();
    return res.json({ ok: true, students: users.map(u => ({ name: u.name, email: u.email, studentCode: '' })) });
  } catch (e) { next(e); }
});

// Student self-profile used by frontend as API.studentMe
router.get('/student/me', authRequired, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    if (req.user?.kind !== 'student' && req.user?.role !== 'viewer') {
      return res.status(403).json({ ok: false, error: 'Student role required' });
    }
    const u = await User.findById(req.user!.id).lean();
    if (!u) return res.status(404).json({ ok: false, error: 'User not found' });
    let s = await Student.findOne({ email: u.email }).lean();
    if (!s) {
      // Backfill Student document for legacy accounts that predate Student creation
      const created = await Student.create({
        name: u.name,
        email: u.email,
        studentCode: `STU-${u._id.toString().slice(-6)}`,
        program: 'B.Tech',
        year: 1,
      });
      s = (created.toObject ? created.toObject() : (created as any)) as any;
    }
    return res.json({
      ok: true,
      student: {
        id: (s && (s as any)._id ? (s as any)._id.toString() : u._id.toString()),
        name: s ? (s as any).name || u.name : u.name,
        email: s ? (s as any).email || u.email : u.email,
        studentCode: s ? (s as any).studentCode || '' : '',
        program: s ? (s as any).program || null : null,
        year: s ? (s as any).year || null : null,
        riskScore: null,
        riskTier: 'unknown',
        lastRiskUpdated: null,
        mentorId: s && (s as any).mentorId ? (s as any).mentorId.toString() : null,
      },
    });
  } catch (e) { next(e); }
});

export default router;
