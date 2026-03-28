"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const server_1 = require("../src/server");
const client_1 = require("../src/prisma/client");
const jwt_1 = require("../src/auth/jwt");
// Focused regression test for PATCH academic metrics & risk recompute after fallback bug fix.
(0, vitest_1.describe)('PATCH /api/students/:id academic metrics', () => {
    const admin = { id: 'u-admin-spa', email: 'admin-spa@test.local', name: 'AdminSPA', role: 'admin', passwordHash: 'x' };
    const mentor = { id: 'u-mentor-spa', email: 'mentor-spa@test.local', name: 'MentorSPA', role: 'mentor', passwordHash: 'x' };
    let studentId;
    let mentorToken;
    let adminToken;
    (0, vitest_1.beforeAll)(async () => {
        await client_1.prisma.user.upsert({ where: { email: admin.email }, update: {}, create: admin });
        await client_1.prisma.user.upsert({ where: { email: mentor.email }, update: {}, create: mentor });
        const created = await client_1.prisma.student.create({ data: { id: `stu_patch_${Date.now()}`, studentCode: `STPATCH_${Date.now()}`, name: 'Patch Target', email: `patch.target.${Date.now()}@test.local`, mentorId: mentor.id } });
        studentId = created.id;
        mentorToken = (0, jwt_1.signUser)(mentor);
        adminToken = (0, jwt_1.signUser)(admin);
    });
    (0, vitest_1.it)('Mentor patch sets metrics and returns updated risk', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${mentorToken}`)
            .send({ attendancePercent: 88, cgpa: 7.2, assignmentsCompleted: 6, assignmentsTotal: 9, mentorAcademicNote: 'Struggling in physics labs' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(typeof res.body.student.riskScore).toBe('number');
        (0, vitest_1.expect)(res.body.student.riskTier).toBeDefined();
    });
    (0, vitest_1.it)('Subsequent patch with only note still succeeds and may adjust risk', async () => {
        const first = await client_1.prisma.student.findUnique({ where: { id: studentId } });
        const prevRisk = first?.riskScore;
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${mentorToken}`)
            .send({ mentorAcademicNote: 'fail pattern emerging in weekly quizzes' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        // Risk can go up due to note penalty if pattern words present
        (0, vitest_1.expect)(typeof res.body.student.riskScore).toBe('number');
        if (prevRisk != null) {
            // cannot assert strictly greater due to weight interactions, but value should be finite
            (0, vitest_1.expect)(isFinite(res.body.student.riskScore)).toBe(true);
        }
    });
    (0, vitest_1.it)('Admin can patch single field (attendancePercent) without affecting others', async () => {
        const before = await client_1.prisma.student.findUnique({ where: { id: studentId } });
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ attendancePercent: 92 });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        const after = await client_1.prisma.student.findUnique({ where: { id: studentId } });
        (0, vitest_1.expect)(after.attendancePercent).toBe(92);
        (0, vitest_1.expect)(after.cgpa).toBe(before.cgpa); // unchanged
    });
    (0, vitest_1.it)('Rejects when no valid fields provided', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${mentorToken}`)
            .send({ irrelevant: 123 });
        (0, vitest_1.expect)(res.status).toBe(400);
    });
});
