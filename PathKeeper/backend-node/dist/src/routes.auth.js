"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const express_1 = require("express");
const jwt_1 = require("./auth/jwt");
const middleware_1 = require("./auth/middleware");
const userStore_1 = require("./store/userStore");
const authRouter = (0, express_1.Router)();
// Login endpoint: Accepts { email, password } and returns JWT + user summary.
// Now backed by Prisma persistence layer.
authRouter.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ ok: false, error: 'Email and password required', status: 400 });
    }
    // Lookup via userStore (Prisma-backed)
    let user;
    try {
        user = await userStore_1.userStore.getByEmail(email);
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'User lookup failed', status: 500 });
    }
    if (!user) {
        return res.status(401).json({ ok: false, error: 'Invalid credentials', status: 401 });
    }
    if (password.length < 8) {
        return res.status(400).json({ ok: false, error: 'Password too short', status: 400 });
    }
    const match = await bcryptjs_1.default.compare(password, user.passwordHash);
    if (!match) {
        return res.status(401).json({ ok: false, error: 'Invalid credentials', status: 401 });
    }
    const token = (0, jwt_1.signUser)(user);
    return res.json({ ok: true, token, user: { id: user.id, email: user.email, role: user.role, name: user.name } });
});
// Basic token decode view (legacy). Keep for compatibility.
authRouter.get('/me', middleware_1.authRequired, async (req, res) => {
    try {
        if (!req.user)
            return res.status(401).json({ ok: false, error: 'Unauthenticated', status: 401 });
        const full = await userStore_1.userStore.getById(req.user.id);
        if (!full)
            return res.status(404).json({ ok: false, error: 'Not found', status: 404 });
        return res.json({ ok: true, user: { id: full.id, email: full.email, role: full.role, name: full.name } });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Failed', status: 500 });
    }
});
// PATCH /auth/me -> update own name/email
authRouter.patch('/me', middleware_1.authRequired, async (req, res) => {
    try {
        if (!req.user)
            return res.status(401).json({ ok: false, error: 'Unauthenticated', status: 401 });
        const { name, email } = req.body || {};
        if (!name && !email)
            return res.status(400).json({ ok: false, error: 'Nothing to update', status: 400 });
        if (name && (typeof name !== 'string' || name.trim().length < 2))
            return res.status(400).json({ ok: false, error: 'Invalid name', status: 400 });
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
            return res.status(400).json({ ok: false, error: 'Invalid email', status: 400 });
        if (email) {
            const existing = await userStore_1.userStore.getByEmail(email);
            if (existing && existing.id !== req.user.id)
                return res.status(409).json({ ok: false, error: 'Email already used', status: 409 });
        }
        const data = {};
        if (name)
            data.name = name.trim();
        if (email)
            data.email = email.trim();
        const updated = await userStore_1.userStore.updateProfile(req.user.id, data);
        const requireRelogin = !!email && email !== req.user.email;
        try {
            // @ts-ignore dynamic audit guard
            const prismaAny = require('./prisma/client').prisma;
            if (prismaAny?.auditLog?.create) {
                prismaAny.auditLog.create({ data: { action: 'self.updateProfile', actorId: req.user.id, userId: req.user.id, details: JSON.stringify({ nameChanged: !!name, emailChanged: !!email }) } }).catch(() => { });
            }
        }
        catch (auditErr) {
            // swallow audit errors but attach debug hint
            res._auditErr = auditErr.message;
        }
        return res.json({ ok: true, user: { id: updated.id, email: updated.email, name: updated.name, role: updated.role }, requireRelogin });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Update failed', status: 500, trace: e.stack });
    }
});
// POST /auth/me/password { currentPassword, newPassword }
authRouter.post('/me/password', middleware_1.authRequired, async (req, res) => {
    try {
        if (!req.user)
            return res.status(401).json({ ok: false, error: 'Unauthenticated', status: 401 });
        const { currentPassword, newPassword } = req.body || {};
        if (!currentPassword || !newPassword)
            return res.status(400).json({ ok: false, error: 'Missing fields', status: 400 });
        if (newPassword.length < 8)
            return res.status(400).json({ ok: false, error: 'Password too short', status: 400 });
        const full = await userStore_1.userStore.getById(req.user.id);
        if (!full)
            return res.status(404).json({ ok: false, error: 'Not found', status: 404 });
        const match = await bcryptjs_1.default.compare(currentPassword, full.passwordHash);
        if (!match)
            return res.status(401).json({ ok: false, error: 'Current password incorrect', status: 401 });
        if (await bcryptjs_1.default.compare(newPassword, full.passwordHash))
            return res.status(400).json({ ok: false, error: 'New password must differ', status: 400 });
        const newHash = await bcryptjs_1.default.hash(newPassword, 10);
        await userStore_1.userStore.updatePassword(full.id, newHash);
        try {
            // @ts-ignore dynamic audit guard
            const prismaAny = require('./prisma/client').prisma;
            if (prismaAny?.auditLog?.create) {
                prismaAny.auditLog.create({ data: { action: 'self.changePassword', actorId: req.user.id, userId: req.user.id } }).catch(() => { });
            }
        }
        catch (auditErr) {
            res._auditErr = auditErr.message;
        }
        return res.json({ ok: true, requireRelogin: true });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Password change failed', status: 500, trace: e.stack });
    }
});
exports.default = authRouter;
