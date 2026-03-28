"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const Student_1 = require("../models/Student");
const User_1 = require("../models/User");
const router = (0, express_1.Router)();
// Simple dev helper: if there are no students, create some sample ones.
async function ensureSeedData() {
    const count = await Student_1.Student.countDocuments();
    if (count > 0)
        return;
    const samples = [];
    const programs = ['B.Tech CSE', 'B.Tech ECE', 'BCA', 'MCA'];
    for (let i = 1; i <= 30; i++) {
        samples.push({
            name: `Student ${i}`,
            email: `student${i}@example.com`,
            studentCode: `STU-${1000 + i}`,
            program: programs[i % programs.length],
            year: (i % 4) + 1,
            attendancePercent: 60 + (i * 3) % 40,
            cgpa: 6 + (i % 4),
            assignmentsCompleted: 5 + (i % 5),
            assignmentsTotal: 10,
            mentorAcademicNote: '',
        });
    }
    await Student_1.Student.insertMany(samples);
}
// GET /api/students?page=1&pageSize=20&search=term
router.get('/', auth_1.authRequired, async (req, res) => {
    try {
        await ensureSeedData();
        const role = req.user?.role;
        if (role === 'viewer' || req.user?.kind === 'student') {
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        }
        const page = Math.max(parseInt(String(req.query.page || '1'), 10) || 1, 1);
        const pageSizeRaw = parseInt(String(req.query.pageSize || '20'), 10) || 20;
        const pageSize = Math.min(Math.max(pageSizeRaw, 1), 100);
        const search = req.query.search ? String(req.query.search) : undefined;
        const query = {};
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { studentCode: { $regex: search, $options: 'i' } },
            ];
        }
        // Mentors/teachers can only view their assigned students.
        if (role === 'mentor' || role === 'teacher') {
            query.mentorId = req.user.id;
        }
        const total = await Student_1.Student.countDocuments(query);
        const students = await Student_1.Student.find(query)
            .sort({ createdAt: -1 })
            .skip((page - 1) * pageSize)
            .limit(pageSize)
            .lean();
        const data = students.map((s) => ({
            id: s._id.toString(),
            name: s.name,
            email: s.email,
            studentCode: s.studentCode,
            program: s.program,
            year: s.year,
            attendancePercent: s.attendancePercent ?? null,
            cgpa: s.cgpa ?? null,
            assignmentsCompleted: s.assignmentsCompleted ?? null,
            assignmentsTotal: s.assignmentsTotal ?? null,
            mentorAcademicNote: s.mentorAcademicNote ?? null,
            mentorId: s.mentorId ? s.mentorId.toString() : null,
            riskScore: null,
            riskTier: 'unknown',
            lastRiskUpdated: null,
        }));
        return res.json({ ok: true, data, total, page, pageSize });
    }
    catch (e) {
        console.error('students:list error', e);
        return res.status(500).json({ ok: false, error: 'Failed to list students' });
    }
});
// Counselor-only: students without mentor
router.get('/unassigned', auth_1.authRequired, auth_1.requireCounselor, async (_req, res) => {
    try {
        const students = await Student_1.Student.find({ $or: [{ mentorId: null }, { mentorId: { $exists: false } }] })
            .sort({ createdAt: -1 })
            .lean();
        const data = students.map((s) => ({
            id: s._id.toString(),
            name: s.name,
            email: s.email,
            studentCode: s.studentCode,
            program: s.program,
            year: s.year,
            mentorId: s.mentorId ? s.mentorId.toString() : null,
            riskScore: null,
            riskTier: 'unknown',
            lastRiskUpdated: null,
        }));
        return res.json({ ok: true, data });
    }
    catch (e) {
        console.error('students:unassigned error', e);
        return res.status(500).json({ ok: false, error: 'Failed to list unassigned students' });
    }
});
// Student 360 view used by mentor and student dashboards.
// For now this provides a simplified, non-risk view built from the Student record.
router.get('/:id/360', auth_1.authRequired, async (req, res) => {
    try {
        const { id } = req.params;
        const role = req.user?.role;
        let lookupStudentId = id;
        if (role === 'viewer' || req.user?.kind === 'student') {
            // Students can only view their own 360; ignore mismatched path IDs.
            const u = await User_1.User.findById(req.user.id).lean();
            if (!u)
                return res.status(404).json({ ok: false, error: 'User not found' });
            const student = await Student_1.Student.findOne({ email: u.email }).lean();
            if (!student?._id)
                return res.status(404).json({ ok: false, error: 'Student record not found' });
            lookupStudentId = student._id.toString();
        }
        const studentDoc = await Student_1.Student.findById(lookupStudentId).lean();
        if (!studentDoc)
            return res.status(404).json({ ok: false, error: 'Student not found' });
        if (role === 'mentor' || role === 'teacher') {
            const assigned = studentDoc.mentorId ? studentDoc.mentorId.toString() : null;
            if (!assigned || assigned !== req.user.id) {
                return res.status(403).json({ ok: false, error: 'Forbidden' });
            }
        }
        const attendance = typeof studentDoc.attendancePercent === 'number' ? studentDoc.attendancePercent : 70;
        const cgpa = typeof studentDoc.cgpa === 'number' ? studentDoc.cgpa : 2.5;
        const ac = typeof studentDoc.assignmentsCompleted === 'number' ? studentDoc.assignmentsCompleted : 6;
        const at = typeof studentDoc.assignmentsTotal === 'number' ? studentDoc.assignmentsTotal : 10;
        // Simple synthetic trend and notes (non-ML, static shapes)
        const trend = Array.from({ length: 6 }).map((_, idx) => ({ idx, score: Math.max(40, Math.min(100, attendance - idx * 3)) / 100 }));
        const assignments = Array.from({ length: 5 }).map((_, idx) => ({
            type: 'Assignment',
            when: new Date(Date.now() - idx * 7 * 24 * 60 * 60 * 1000).toISOString(),
            score: 60 + idx * 5,
        }));
        const notes = [];
        const meetings = [];
        return res.json({
            ok: true,
            student: {
                id: studentDoc._id.toString(),
                name: studentDoc.name,
                email: studentDoc.email,
                studentCode: studentDoc.studentCode,
                program: studentDoc.program || null,
                year: studentDoc.year || null,
                riskScore: null,
                riskTier: 'unknown',
                lastRiskUpdated: null,
                mentorId: studentDoc.mentorId ? studentDoc.mentorId.toString() : null,
            },
            academics: {
                attendancePercent: attendance,
                cgpa,
                assignmentsCompleted: ac,
                assignmentsTotal: at,
                subjects: studentDoc.subjects || [],
                mentorAcademicNote: studentDoc.mentorAcademicNote || null,
                lastAcademicUpdate: studentDoc.updatedAt?.toISOString?.() || null,
            },
            trend,
            assignments,
            notes,
            meetings,
        });
    }
    catch (e) {
        console.error('students:360 error', e);
        return res.status(500).json({ ok: false, error: 'Failed to load student 360' });
    }
});
exports.default = router;
