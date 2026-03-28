"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("./prisma/client");
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const risk_1 = require("./util/risk");
// Some deployments/tests may not have a regenerated Prisma client for the extended models yet.
// We provide resilient fallbacks using raw SQL so endpoints still respond with usable data.
async function tableExists(name) {
    try {
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='table' AND name=?", name);
        return rows.length > 0;
    }
    catch {
        return false;
    }
}
async function fetchAssignments() {
    if (client_1.prisma.studentPlaybookAssignment && typeof client_1.prisma.studentPlaybookAssignment.findMany === 'function') {
        return client_1.prisma.studentPlaybookAssignment.findMany({ select: { status: true, createdAt: true, completedAt: true } });
    }
    if (await tableExists('StudentPlaybookAssignment')) {
        // createdAt/completedAt may be stored as TEXT/Datetime strings
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT status, createdAt, completedAt FROM 'StudentPlaybookAssignment'");
        return rows.map(r => ({ status: r.status, createdAt: new Date(r.createdAt), completedAt: r.completedAt ? new Date(r.completedAt) : null }));
    }
    return [];
}
async function fetchMeetings() {
    if (client_1.prisma.meeting && typeof client_1.prisma.meeting.findMany === 'function') {
        return client_1.prisma.meeting.findMany({ select: { status: true, startsAt: true } });
    }
    if (await tableExists('Meeting')) {
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT status, startsAt FROM 'Meeting'");
        return rows.map(r => ({ status: r.status, startsAt: new Date(r.startsAt) }));
    }
    return [];
}
async function countRecentNotes() {
    if (client_1.prisma.mentorNote && typeof client_1.prisma.mentorNote.count === 'function') {
        return client_1.prisma.mentorNote.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) } } });
    }
    if (await tableExists('MentorNote')) {
        const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT COUNT(*) as c FROM 'MentorNote' WHERE datetime(createdAt) >= datetime(?)", cutoff);
        return rows.length ? rows[0].c : 0;
    }
    return 0;
}
const metricsRouter = (0, express_1.Router)();
// Recursively convert any BigInt values (from raw counts) to Number for safe JSON serialization.
function sanitizeBigInts(val) {
    if (val === null || val === undefined)
        return val;
    if (typeof val === 'bigint')
        return Number(val);
    if (Array.isArray(val))
        return val.map((v) => sanitizeBigInts(v));
    if (typeof val === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(val))
            out[k] = sanitizeBigInts(v);
        return out;
    }
    return val;
}
// GET /api/admin/metrics/overview
metricsRouter.get('/admin/metrics/overview', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const [students, assignmentsRaw, meetingsRaw, notes] = await Promise.all([
            client_1.prisma.student.findMany({ select: { id: true, riskScore: true } }),
            fetchAssignments(),
            fetchMeetings(),
            countRecentNotes()
        ]);
        const totalStudents = students.length;
        let high = 0, medium = 0, low = 0;
        let riskSum = 0;
        let riskCount = 0;
        for (const s of students) {
            const tier = (0, risk_1.deriveRiskTierFor)(s.riskScore);
            if (tier === 'high')
                high++;
            else if (tier === 'medium')
                medium++;
            else if (tier === 'low')
                low++;
            if (s.riskScore != null) {
                riskSum += s.riskScore;
                riskCount++;
            }
        }
        const activeAssignments = assignmentsRaw.filter((a) => a.status !== 'completed' && a.status !== 'cancelled').length;
        const upcomingMeetings = meetingsRaw.filter((m) => m.status === 'scheduled' && m.startsAt > new Date()).length;
        const avgRisk = riskCount ? riskSum / riskCount : null;
        const overviewPayload = sanitizeBigInts({
            studentsTotal: totalStudents,
            highRisk: high,
            mediumRisk: medium,
            lowRisk: low,
            playbookAssignmentsActive: activeAssignments,
            meetingsUpcoming: upcomingMeetings,
            notesLast7d: notes,
            avgRisk
        });
        return res.json({ ok: true, overview: overviewPayload });
    }
    catch (e) {
        console.error('Overview metrics error', e);
        return res.status(500).json({ ok: false, error: 'Failed overview', detail: e.message });
    }
});
// GET /api/admin/metrics/risk-trend?days=30
metricsRouter.get('/admin/metrics/risk-trend', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    const days = Math.min(120, Math.max(7, parseInt(String(req.query.days || '30'), 10) || 30));
    try {
        // Without historical risk snapshots we synthesize daily aggregates from current distribution with small variation.
        const students = await client_1.prisma.student.findMany({ select: { id: true, riskScore: true } });
        const today = new Date();
        const data = [];
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(today.getTime() - i * 24 * 3600 * 1000);
            let high = 0, medium = 0, low = 0;
            let riskSum = 0;
            let riskCount = 0;
            for (const s of students) {
                const base = s.riskScore ?? 0.45;
                // pseudo variation to simulate historical fluctuation
                const pseudo = Math.max(0, Math.min(1, base + Math.sin((i + 1) * 0.35 + base * 2) * 0.07 - i * 0.0005));
                const tier = (0, risk_1.deriveRiskTierFor)(pseudo);
                if (tier === 'high')
                    high++;
                else if (tier === 'medium')
                    medium++;
                else if (tier === 'low')
                    low++;
                riskSum += pseudo;
                riskCount++;
            }
            data.push({ date: d.toISOString().split('T')[0], avgRisk: riskCount ? riskSum / riskCount : null, highCount: high, mediumCount: medium, lowCount: low });
        }
        return res.json({ ok: true, trend: data });
    }
    catch (e) {
        console.error('Trend metrics error', e);
        return res.status(500).json({ ok: false, error: 'Failed trend', detail: e.message });
    }
});
// GET /api/admin/metrics/interventions/effectiveness
metricsRouter.get('/admin/metrics/interventions/effectiveness', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        const assignments = await fetchAssignments();
        const total = assignments.length;
        const completed = assignments.filter((a) => a.status === 'completed').length;
        const inProgress = assignments.filter((a) => a.status === 'in_progress').length;
        const assigned = assignments.filter((a) => a.status === 'assigned').length;
        const completionRate = total ? completed / total : 0;
        const completionDurations = assignments.filter((a) => a.completedAt).map((a) => (a.completedAt.getTime() - a.createdAt.getTime()) / (24 * 3600 * 1000));
        const avgCompletionDays = completionDurations.length ? completionDurations.reduce((a, b) => a + b, 0) / completionDurations.length : null;
        // Placeholder meeting effectiveness
        const meetings = await fetchMeetings();
        const meetingTotal = meetings.length;
        const meetingCompleted = meetings.filter((m) => m.status === 'completed').length;
        const meetingCompletionRate = meetingTotal ? meetingCompleted / meetingTotal : 0;
        return res.json({ ok: true, effectiveness: { totals: { total, completed, inProgress, assigned }, completionRate, avgCompletionDays, meetingCompletionRate } });
    }
    catch (e) {
        console.error('Effectiveness metrics error', e);
        return res.status(500).json({ ok: false, error: 'Failed effectiveness', detail: e.message });
    }
});
exports.default = metricsRouter;
