"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const userStore_1 = require("./store/userStore");
const client_1 = require("./prisma/client");
function toPublic(u) {
    return { id: u.id, email: u.email, name: u.name, role: u.role, createdAt: u.createdAt };
}
const usersRouter = (0, express_1.Router)();
// All endpoints require auth + admin role.
usersRouter.use(middleware_1.authRequired, (req, res, next) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    next();
});
// List users with pagination & search
usersRouter.get('/', async (req, res) => {
    try {
        const role = req.query.role || undefined;
        const page = parseInt(req.query.page || '1', 10);
        const pageSize = Math.min(100, parseInt(req.query.pageSize || '25', 10));
        const search = req.query.search || undefined;
        const skip = (page - 1) * pageSize;
        const { users, total } = await userStore_1.userStore.list({ skip, take: pageSize, role, search });
        return res.json({ ok: true, users: users.map(toPublic), page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'List failed', status: 500 });
    }
});
// Export CSV (role/search filters)
usersRouter.get('/export.csv', async (req, res) => {
    try {
        const role = req.query.role || undefined;
        const search = req.query.search || undefined;
        const { users } = await userStore_1.userStore.list({ skip: 0, take: 10000, role, search });
        const header = 'id,name,email,role,createdAt';
        const lines = users.map(u => `${u.id},"${u.name.replace(/"/g, '""')}",${u.email},${u.role},${u.createdAt.toISOString()}`);
        const csv = [header, ...lines].join('\n');
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="users_export.csv"');
        return res.send(csv);
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Export failed', status: 500 });
    }
});
// Create user { email, name, role, password }
usersRouter.post('/', async (req, res) => {
    const { email, name, role, password } = req.body || {};
    if (!email || !name || !role || !password)
        return res.status(400).json({ ok: false, error: 'Missing fields', status: 400 });
    if (password.length < 8)
        return res.status(400).json({ ok: false, error: 'Password too short', status: 400 });
    const allowedRoles = ['admin', 'counselor', 'viewer', 'mentor'];
    if (!allowedRoles.includes(role))
        return res.status(400).json({ ok: false, error: 'Invalid role', status: 400 });
    try {
        const existing = await userStore_1.userStore.getByEmail(email);
        if (existing)
            return res.status(409).json({ ok: false, error: 'Email already exists', status: 409 });
        const user = await userStore_1.userStore.add({
            id: crypto_1.default.randomUUID(),
            email,
            name,
            role,
            passwordHash: await bcryptjs_1.default.hash(password, 10)
        });
        // Audit log (may require prisma generate after adding model)
        // @ts-ignore - auditLog added in schema
        if (client_1.prisma.auditLog)
            await client_1.prisma.auditLog.create({ data: { action: 'user.create', actorId: req.user?.id, userId: user.id, details: JSON.stringify({ email, role }) } });
        return res.status(201).json({ ok: true, user: toPublic(user) });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Create failed', status: 500 });
    }
});
// Delete user by id
usersRouter.delete('/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const existing = await userStore_1.userStore.getById(id);
        if (!existing)
            return res.status(404).json({ ok: false, error: 'Not found', status: 404 });
        // Optional: prevent self-delete to avoid lockout
        if (existing.role === 'admin') {
            // Count remaining admins: simple re-list filter
            const { users: adminUsers } = await userStore_1.userStore.list({ role: 'admin', take: 1000 });
            if (adminUsers.length <= 1 && existing.role === 'admin')
                return res.status(400).json({ ok: false, error: 'Cannot delete last admin', status: 400 });
        }
        await userStore_1.userStore.delete(id);
        // @ts-ignore
        if (client_1.prisma.auditLog)
            await client_1.prisma.auditLog.create({ data: { action: 'user.delete', actorId: req.user?.id, userId: id } });
        return res.json({ ok: true, deletedId: id });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Delete failed', status: 500 });
    }
});
// Reset password { password }
usersRouter.post('/:id/reset-password', async (req, res) => {
    const { id } = req.params;
    const { password } = req.body || {};
    if (!password || password.length < 8)
        return res.status(400).json({ ok: false, error: 'Password too short', status: 400 });
    try {
        const existing = await userStore_1.userStore.getById(id);
        if (!existing)
            return res.status(404).json({ ok: false, error: 'Not found', status: 404 });
        const hash = await bcryptjs_1.default.hash(password, 10);
        await userStore_1.userStore.updatePassword(id, hash);
        // @ts-ignore
        if (client_1.prisma.auditLog)
            await client_1.prisma.auditLog.create({ data: { action: 'user.resetPassword', actorId: req.user?.id, userId: id } });
        return res.json({ ok: true, id });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Reset failed', status: 500 });
    }
});
// Change role
usersRouter.patch('/:id/role', async (req, res) => {
    const { id } = req.params;
    const { role } = req.body || {};
    const allowedRoles = ['admin', 'counselor', 'viewer', 'mentor'];
    if (!role || !allowedRoles.includes(role))
        return res.status(400).json({ ok: false, error: 'Invalid role', status: 400 });
    try {
        const existing = await userStore_1.userStore.getById(id);
        if (!existing)
            return res.status(404).json({ ok: false, error: 'Not found', status: 404 });
        await userStore_1.userStore.updateRole(id, role);
        // @ts-ignore
        if (client_1.prisma.auditLog)
            await client_1.prisma.auditLog.create({ data: { action: 'user.updateRole', actorId: req.user?.id, userId: id, details: JSON.stringify({ from: existing.role, to: role }) } });
        return res.json({ ok: true, id, role });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Role update failed', status: 500 });
    }
});
// List audit logs (basic pagination)
usersRouter.get('/audit/logs', async (req, res) => {
    try {
        const page = parseInt(req.query.page || '1', 10);
        const pageSize = Math.min(200, parseInt(req.query.pageSize || '50', 10));
        const skip = (page - 1) * pageSize;
        // @ts-ignore
        if (!client_1.prisma.auditLog)
            return res.json({ ok: true, logs: [], page, pageSize, total: 0, totalPages: 0 });
        const [rows, total] = await Promise.all([
            // @ts-ignore
            client_1.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip, take: pageSize }),
            // @ts-ignore
            client_1.prisma.auditLog.count()
        ]);
        return res.json({ ok: true, logs: rows, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: e.message || 'Audit list failed', status: 500 });
    }
});
exports.default = usersRouter;
