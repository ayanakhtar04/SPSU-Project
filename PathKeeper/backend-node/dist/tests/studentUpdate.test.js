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
// We'll use raw SQL fallback columns (academic fields) assuming migration raw executed externally.
const admin = { id: 'u-admin-su', email: 'admin-su@test.local', name: 'AdminSU', role: 'admin', passwordHash: 'x' };
const mentor = { id: 'u-mentor-su', email: 'mentor-su@test.local', name: 'MentorSU', role: 'mentor', passwordHash: 'x' };
const otherMentor = { id: 'u-mentor2-su', email: 'mentor2-su@test.local', name: 'Mentor2SU', role: 'mentor', passwordHash: 'x' };
let studentId;
(0, vitest_1.beforeAll)(async () => {
    await client_1.prisma.user.upsert({ where: { email: admin.email }, update: {}, create: admin });
    await client_1.prisma.user.upsert({ where: { email: mentor.email }, update: {}, create: mentor });
    await client_1.prisma.user.upsert({ where: { email: otherMentor.email }, update: {}, create: otherMentor });
    const email = `student.update+${Date.now()}@test.local`;
    await client_1.prisma.student.deleteMany({ where: { email: { contains: 'student.update@', mode: 'insensitive' } } }).catch(() => { });
    const created = await client_1.prisma.student.create({ data: { id: `stu_${Date.now()}`, studentCode: `SCODE_${Date.now()}`, name: 'Student Update', email, mentorId: mentor.id } });
    studentId = created.id;
});
(0, vitest_1.describe)('Student academic update', () => {
    const adminToken = (0, jwt_1.signUser)(admin);
    const mentorToken = (0, jwt_1.signUser)(mentor);
    const otherMentorToken = (0, jwt_1.signUser)(otherMentor);
    (0, vitest_1.it)('Mentor can update own student and risk recalculates', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${mentorToken}`)
            .send({ attendancePercent: 80, cgpa: 7.5, assignmentsCompleted: 8, assignmentsTotal: 10, mentorAcademicNote: 'Student is doing fine' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.student.riskScore).toBeDefined();
        (0, vitest_1.expect)(res.body.student.riskTier).toBeDefined();
    });
    (0, vitest_1.it)('Other mentor cannot update student not assigned to them', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${otherMentorToken}`)
            .send({ attendancePercent: 50 });
        (0, vitest_1.expect)(res.status).toBe(403);
    });
    (0, vitest_1.it)('Admin can update any student', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ attendancePercent: 90, mentorAcademicNote: 'Improved performance, fewer absences' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
    });
    (0, vitest_1.it)('Rejects empty payload', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${mentorToken}`)
            .send({});
        (0, vitest_1.expect)(res.status).toBe(400);
    });
});
