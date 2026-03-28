"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("./prisma/client");
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const router = (0, express_1.Router)();
// List playbooks (active only by default)
// GET /api/playbooks?all=1&category=Attendance
router.get('/', middleware_1.authRequired, async (req, res) => {
    try {
        const all = String(req.query.all || '0') === '1';
        const category = req.query.category ? String(req.query.category) : undefined;
        const where = {};
        if (!all)
            where.active = true;
        if (category)
            where.category = category;
        const rows = await client_1.prisma.interventionPlaybook.findMany({ where, orderBy: { createdAt: 'asc' } });
        return res.json({ ok: true, playbooks: rows });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Failed to list playbooks' });
    }
});
// Create playbook (admin only)
router.post('/', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    const { key, title, description, category, steps } = req.body || {};
    if (!key || !title)
        return res.status(400).json({ ok: false, error: 'Missing key/title' });
    try {
        const created = await client_1.prisma.interventionPlaybook.create({ data: { key, title, description, category, steps } });
        return res.json({ ok: true, playbook: created });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Create failed' });
    }
});
// Assign playbook to student (mentor/admin/counselor)
router.post('/assign', middleware_1.authRequired, async (req, res) => {
    const { studentId, playbookId, notes } = req.body || {};
    if (!studentId || !playbookId)
        return res.status(400).json({ ok: false, error: 'Missing studentId or playbookId' });
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role)))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const assignment = await client_1.prisma.studentPlaybookAssignment.create({ data: { studentId, playbookId, mentorId: req.user?.id, notes } });
        return res.json({ ok: true, assignment });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Assign failed' });
    }
});
// List assignments for a student
router.get('/student/:studentId', middleware_1.authRequired, async (req, res) => {
    const { studentId } = req.params;
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role)))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const assignments = await client_1.prisma.studentPlaybookAssignment.findMany({ where: { studentId }, include: { playbook: true } });
        return res.json({ ok: true, assignments });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Failed to load assignments' });
    }
});
// Update assignment status
router.patch('/assignment/:id/status', middleware_1.authRequired, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!status)
        return res.status(400).json({ ok: false, error: 'Missing status' });
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role)))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const updated = await client_1.prisma.studentPlaybookAssignment.update({ where: { id }, data: { status, completedAt: status === 'completed' ? new Date() : null } });
        return res.json({ ok: true, assignment: updated });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Update failed' });
    }
});
// Add mentor note
router.post('/notes', middleware_1.authRequired, async (req, res) => {
    const { studentId, note } = req.body || {};
    if (!studentId || !note)
        return res.status(400).json({ ok: false, error: 'Missing fields' });
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role)))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const created = await client_1.prisma.mentorNote.create({ data: { studentId, note, mentorId: req.user?.id } });
        return res.json({ ok: true, note: created });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Note add failed' });
    }
});
// List notes for a student (latest first)
router.get('/notes/:studentId', middleware_1.authRequired, async (req, res) => {
    const { studentId } = req.params;
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role)))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const notes = await client_1.prisma.mentorNote.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' } });
        return res.json({ ok: true, notes });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Load notes failed' });
    }
});
exports.default = router;
