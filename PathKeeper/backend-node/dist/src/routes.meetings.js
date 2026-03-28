"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("./prisma/client");
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const router = (0, express_1.Router)();
// List upcoming + recent meetings for a student (next 30 days & last 7 days)
router.get('/student/:studentId', middleware_1.authRequired, async (req, res) => {
    const { studentId } = req.params;
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const now = new Date();
    const pastWindow = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const futureWindow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    try {
        const meetings = await client_1.prisma.meeting.findMany({
            where: { studentId, OR: [{ startsAt: { gte: pastWindow, lte: futureWindow } }] },
            orderBy: { startsAt: 'asc' }
        });
        return res.json({ ok: true, meetings });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Failed to list meetings' });
    }
});
// Create meeting
router.post('/', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { studentId, title, startsAt, endsAt, location, notes } = req.body || {};
    if (!studentId || !title || !startsAt || !endsAt)
        return res.status(400).json({ ok: false, error: 'Missing required fields' });
    try {
        const start = new Date(startsAt);
        const end = new Date(endsAt);
        if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
            return res.status(400).json({ ok: false, error: 'Invalid time range' });
        }
        const meeting = await client_1.prisma.meeting.create({ data: { studentId, mentorId: req.user?.id, title, startsAt: start, endsAt: end, location, notes } });
        return res.json({ ok: true, meeting });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Create failed' });
    }
});
// Cancel meeting
router.patch('/:id/cancel', middleware_1.authRequired, async (req, res) => {
    const { id } = req.params;
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    try {
        const existing = await client_1.prisma.meeting.findUnique({ where: { id } });
        if (!existing)
            return res.status(404).json({ ok: false, error: 'Not found' });
        if (existing.status === 'cancelled')
            return res.json({ ok: true, meeting: existing });
        const updated = await client_1.prisma.meeting.update({ where: { id }, data: { status: 'cancelled' } });
        return res.json({ ok: true, meeting: updated });
    }
    catch {
        return res.status(500).json({ ok: false, error: 'Cancel failed' });
    }
});
exports.default = router;
