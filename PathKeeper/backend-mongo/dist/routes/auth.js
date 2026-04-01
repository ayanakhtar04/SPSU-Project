"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const Student_1 = require("../models/Student");
const env_1 = require("../config/env");
const router = (0, express_1.Router)();
async function createUserWithRole(name, email, password, role) {
    const existing = await User_1.User.findOne({ email });
    if (existing)
        throw Object.assign(new Error('Email already in use'), { status: 400 });
    const passwordHash = await bcryptjs_1.default.hash(password, 10);
    const user = await User_1.User.create({ name, email, passwordHash, role });
    return user;
}
async function loginWithRole(email, password, expectedRoles) {
    const user = await User_1.User.findOne({ email });
    if (!user || !expectedRoles.includes(user.role))
        throw Object.assign(new Error('Invalid credentials'), { status: 401 });
    const ok = await bcryptjs_1.default.compare(password, user.passwordHash);
    if (!ok)
        throw Object.assign(new Error('Invalid credentials'), { status: 401 });
    const kind = user.role === 'viewer' ? 'student' : 'user';
    // For students, also include sub = Student._id so mentee form can key by student id
    let sub;
    if (kind === 'student') {
        let s = await Student_1.Student.findOne({ email: user.email }).lean();
        if (!s) {
            const created = await Student_1.Student.create({
                name: user.name,
                email: user.email,
                studentCode: `STU-${user._id.toString().slice(-6)}`,
                program: 'B.Tech',
                year: 1,
            });
            s = created.toObject ? created.toObject() : created;
        }
        if (s && s._id)
            sub = s._id.toString();
    }
    const token = (0, auth_1.signToken)({ id: user._id.toString(), role: user.role, kind, ...(sub && { sub }) });
    return { user, token, kind };
}
// Student signup/login
router.post('/student/signup', async (req, res, next) => {
    try {
        const { name, email, password, studentCode, program, year } = req.body || {};
        if (!name || !email || !password)
            return res.status(400).json({ ok: false, error: 'Missing fields' });
        const user = await createUserWithRole(name, email, password, 'viewer');
        // Also create a Student record linked by email for dashboards
        const student = await Student_1.Student.create({
            name,
            email,
            studentCode: studentCode || `STU-${user._id.toString().slice(-6)}`,
            program: program || 'B.Tech',
            year: year || 1,
        });
        const token = (0, auth_1.signToken)({ id: user._id.toString(), role: user.role, kind: 'student', sub: student._id.toString() });
        return res.json({ ok: true, token, student: { id: user._id, name: user.name, email: user.email } });
    }
    catch (e) {
        next(e);
    }
});
router.post('/student/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, token } = await loginWithRole(email, password, ['viewer']);
        return res.json({ ok: true, token, student: { id: user._id, name: user.name, email: user.email } });
    }
    catch (e) {
        next(e);
    }
});
// Mentor/teacher signup/login
router.post('/mentor/signup', async (req, res, next) => {
    try {
        const { name, email, password } = req.body || {};
        if (!name || !email || !password)
            return res.status(400).json({ ok: false, error: 'Missing fields' });
        const user = await createUserWithRole(name, email, password, 'mentor');
        const token = (0, auth_1.signToken)({ id: user._id.toString(), role: user.role, kind: 'user' });
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
});
router.post('/mentor/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, token } = await loginWithRole(email, password, ['mentor']);
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
});
router.post('/teacher/signup', async (req, res, next) => {
    try {
        const { name, email, password } = req.body || {};
        if (!name || !email || !password)
            return res.status(400).json({ ok: false, error: 'Missing fields' });
        const user = await createUserWithRole(name, email, password, 'teacher');
        const token = (0, auth_1.signToken)({ id: user._id.toString(), role: user.role, kind: 'user' });
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
});
router.post('/teacher/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, token } = await loginWithRole(email, password, ['teacher']);
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
});
// Coordinator (formerly counselor) signup/login
const coordinatorSignupHandler = async (req, res, next) => {
    try {
        const { name, email, password, signupSecret } = req.body || {};
        if (!name || !email || !password)
            return res.status(400).json({ ok: false, error: 'Missing fields' });
        if (env_1.CONFIG.COORDINATOR_SIGNUP_SECRET && String(signupSecret || '') !== env_1.CONFIG.COORDINATOR_SIGNUP_SECRET) {
            return res.status(403).json({ ok: false, error: 'Coordinator signup disabled' });
        }
        const user = await createUserWithRole(name, email, password, 'coordinator');
        const token = (0, auth_1.signToken)({ id: user._id.toString(), role: user.role, kind: 'user' });
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
};
const coordinatorLoginHandler = async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, token } = await loginWithRole(email, password, ['coordinator', 'counselor']);
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
};
router.post('/coordinator/signup', coordinatorSignupHandler);
router.post('/coordinator/login', coordinatorLoginHandler);
// Legacy counselor endpoints (aliases)
router.post('/counselor/signup', coordinatorSignupHandler);
router.post('/counselor/login', coordinatorLoginHandler);
// Generic admin / user login maps to /auth/login
router.post('/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        const { user, token } = await loginWithRole(email, password, ['admin', 'mentor', 'teacher', 'coordinator', 'counselor']);
        return res.json({ ok: true, token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    }
    catch (e) {
        next(e);
    }
});
// /auth/me, /auth/me (PATCH), /auth/me/password
router.get('/me', auth_1.authRequired, async (req, res, next) => {
    try {
        const u = await User_1.User.findById(req.user.id);
        if (!u)
            return res.status(404).json({ ok: false, error: 'User not found' });
        return res.json({ ok: true, user: { id: u._id, name: u.name, email: u.email, role: u.role } });
    }
    catch (e) {
        next(e);
    }
});
router.patch('/me', auth_1.authRequired, async (req, res, next) => {
    try {
        const { name, email } = req.body || {};
        const u = await User_1.User.findByIdAndUpdate(req.user.id, { $set: { ...(name && { name }), ...(email && { email }) } }, { new: true });
        if (!u)
            return res.status(404).json({ ok: false, error: 'User not found' });
        return res.json({ ok: true, user: { id: u._id, name: u.name, email: u.email, role: u.role } });
    }
    catch (e) {
        next(e);
    }
});
router.post('/me/password', auth_1.authRequired, async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        const u = await User_1.User.findById(req.user.id);
        if (!u)
            return res.status(404).json({ ok: false, error: 'User not found' });
        const ok = await bcryptjs_1.default.compare(currentPassword || '', u.passwordHash);
        if (!ok)
            return res.status(400).json({ ok: false, error: 'Current password incorrect' });
        u.passwordHash = await bcryptjs_1.default.hash(newPassword, 10);
        await u.save();
        return res.json({ ok: true, requireRelogin: true });
    }
    catch (e) {
        next(e);
    }
});
// Simple helper used by some admin UIs: list students via auth API (optional)
router.get('/students', auth_1.authRequired, async (_req, res, next) => {
    try {
        const users = await User_1.User.find({ role: 'viewer' }).select('name email').lean();
        return res.json({ ok: true, students: users.map(u => ({ name: u.name, email: u.email, studentCode: '' })) });
    }
    catch (e) {
        next(e);
    }
});
// Student self-profile used by frontend as API.studentMe
router.get('/student/me', auth_1.authRequired, async (req, res, next) => {
    try {
        if (req.user?.kind !== 'student' && req.user?.role !== 'viewer') {
            return res.status(403).json({ ok: false, error: 'Student role required' });
        }
        const u = await User_1.User.findById(req.user.id).lean();
        if (!u)
            return res.status(404).json({ ok: false, error: 'User not found' });
        let s = await Student_1.Student.findOne({ email: u.email }).lean();
        if (!s) {
            // Backfill Student document for legacy accounts that predate Student creation
            const created = await Student_1.Student.create({
                name: u.name,
                email: u.email,
                studentCode: `STU-${u._id.toString().slice(-6)}`,
                program: 'B.Tech',
                year: 1,
            });
            s = (created.toObject ? created.toObject() : created);
        }
        return res.json({
            ok: true,
            student: {
                id: (s && s._id ? s._id.toString() : u._id.toString()),
                name: s ? s.name || u.name : u.name,
                email: s ? s.email || u.email : u.email,
                studentCode: s ? s.studentCode || '' : '',
                program: s ? s.program || null : null,
                year: s ? s.year || null : null,
                riskScore: null,
                riskTier: 'unknown',
                lastRiskUpdated: null,
                mentorId: s && s.mentorId ? s.mentorId.toString() : null,
            },
        });
    }
    catch (e) {
        next(e);
    }
});
exports.default = router;
