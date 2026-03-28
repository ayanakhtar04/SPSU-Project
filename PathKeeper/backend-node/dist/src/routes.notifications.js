"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const client_1 = require("./prisma/client");
async function sendOutbound(params) {
    // In real implementation, integrate with SMTP/SMS provider.
    // For now, we simulate success immediately.
    return { id: 'prov_' + Math.random().toString(36).slice(2), status: 'sent' };
}
const notificationsRouter = (0, express_1.Router)();
// POST /api/notify  { channel, studentIds?, recipients?, subject?, body }
notificationsRouter.post('/notify', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { channel = 'email', studentIds, recipients, subject, body } = req.body || {};
    if (!body || typeof body !== 'string') {
        return res.status(400).json({ ok: false, error: 'Missing body' });
    }
    if (!['email', 'sms'].includes(channel)) {
        return res.status(400).json({ ok: false, error: 'Unsupported channel' });
    }
    let targetRecipients = [];
    try {
        if (Array.isArray(studentIds) && studentIds.length) {
            const students = await client_1.prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, email: true } });
            targetRecipients.push(...students.filter(s => !!s.email).map(s => ({ studentId: s.id, address: s.email })));
        }
        if (Array.isArray(recipients) && recipients.length) {
            targetRecipients.push(...recipients.filter((r) => typeof r === 'string').map((address) => ({ address })));
        }
        // de-dupe by address
        const seen = new Set();
        targetRecipients = targetRecipients.filter(r => { if (seen.has(r.address))
            return false; seen.add(r.address); return true; });
        if (!targetRecipients.length) {
            return res.status(400).json({ ok: false, error: 'No valid recipients resolved' });
        }
        const createdLogs = [];
        for (const rec of targetRecipients) {
            const sendResult = await sendOutbound({ channel, to: rec.address, subject, body });
            const log = await client_1.prisma.notificationLog.create({ data: {
                    channel,
                    status: sendResult.status,
                    recipient: rec.address,
                    subject: subject || null,
                    body,
                    studentId: rec.studentId || null,
                    createdById: req.user?.id || null
                } });
            createdLogs.push({ id: log.id, channel: log.channel, status: log.status, recipient: log.recipient, studentId: log.studentId });
        }
        return res.json({ ok: true, count: createdLogs.length, notifications: createdLogs });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Failed to send notifications' });
    }
});
// GET /api/notifications/logs?limit=50
notificationsRouter.get('/notifications/logs', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const limit = Math.min(parseInt(String(req.query.limit || '50'), 10) || 50, 200);
    try {
        const logs = await client_1.prisma.notificationLog.findMany({ orderBy: { createdAt: 'desc' }, take: limit });
        return res.json({ ok: true, logs });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Failed to list logs' });
    }
});
// POST /api/assist/draft { contextType, studentId?, tone? }
notificationsRouter.post('/assist/draft', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { contextType = 'general', studentId, tone = 'supportive' } = req.body || {};
    try {
        let studentFragment = '';
        if (studentId) {
            const student = await client_1.prisma.student.findUnique({ where: { id: studentId }, select: { name: true, riskScore: true, program: true } });
            if (student) {
                const riskStr = student.riskScore != null ? `current risk score ${(student.riskScore * 100).toFixed(0)}%.` : 'risk score not yet available.';
                studentFragment = ` regarding student ${student.name} (${student.program || 'Program N/A'}), ${riskStr}`;
            }
        }
        const body = `Hello${studentFragment}\n\nThis is a ${tone} message generated as a starting point for ${contextType} outreach. Please personalize before sending.\n\nKey points:\n- Acknowledge progress\n- Offer specific support resources\n- Encourage next steps\n\nRegards,\nYour Support Team`;
        return res.json({ ok: true, draft: body });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Failed to generate draft' });
    }
});
exports.default = notificationsRouter;
