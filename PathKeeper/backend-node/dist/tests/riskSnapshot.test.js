"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const server_1 = require("../src/server");
const client_1 = require("../src/prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const mentorEmail = `snapshot.mentor.${Date.now()}@example.edu`;
const mentorPass = 'SnapMentor@123';
let token;
let studentId;
async function ensureRiskSnapshotTable() {
    await client_1.prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "RiskSnapshot" (
    id TEXT PRIMARY KEY NOT NULL,
    studentId TEXT NOT NULL,
    riskScore REAL NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    source TEXT,
    FOREIGN KEY(studentId) REFERENCES Student(id) ON DELETE CASCADE
  )`);
    await client_1.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS RiskSnapshot_student_idx ON "RiskSnapshot" (studentId, createdAt)`);
}
(0, vitest_1.beforeAll)(async () => {
    await ensureRiskSnapshotTable();
    // Seed mentor
    await client_1.prisma.user.create({ data: { id: crypto_1.default.randomUUID(), email: mentorEmail, name: 'Snapshot Mentor', role: 'mentor', passwordHash: await bcryptjs_1.default.hash(mentorPass, 10) } });
    // Seed student assigned to mentor with baseline risk
    const student = await client_1.prisma.student.create({ data: { id: crypto_1.default.randomUUID(), studentCode: 'SNAPSTU_' + Date.now(), name: 'Snapshot Student', email: `snap.student.${Date.now()}@example.edu`, mentorId: (await client_1.prisma.user.findUnique({ where: { email: mentorEmail } })).id, riskScore: 0.4 } });
    studentId = student.id;
    const login = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: mentorEmail, password: mentorPass });
    token = login.body.token;
});
(0, vitest_1.describe)('Risk Snapshot Creation', () => {
    (0, vitest_1.it)('creates a snapshot when academic update changes risk', async () => {
        const before = await client_1.prisma.$queryRawUnsafe(`SELECT count(*) as c FROM "RiskSnapshot" WHERE studentId = ?`, studentId);
        const beforeCount = Number(before[0]?.c || 0);
        const res = await (0, supertest_1.default)(server_1.app)
            .patch(`/api/students/${studentId}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ attendancePercent: 50, cgpa: 5, assignmentsCompleted: 2, assignmentsTotal: 10 });
        (0, vitest_1.expect)(res.status).toBe(200);
        const after = await client_1.prisma.$queryRawUnsafe(`SELECT count(*) as c FROM "RiskSnapshot" WHERE studentId = ?`, studentId);
        const afterCount = Number(after[0]?.c || 0);
        (0, vitest_1.expect)(afterCount).toBeGreaterThan(beforeCount);
        const rows = await client_1.prisma.$queryRawUnsafe(`SELECT * FROM "RiskSnapshot" WHERE studentId = ? ORDER BY datetime(createdAt) DESC LIMIT 1`, studentId);
        (0, vitest_1.expect)(rows[0].source).toBe('academic_update');
    });
});
